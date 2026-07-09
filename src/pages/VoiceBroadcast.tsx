import React, { useRef, useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { Button, StatusBadge } from '../components/UI';
import axios from 'axios';

export const VoiceBroadcast: React.FC = () => {
  const { voiceBroadcast, uploadAudio, isRequestPending } = useApp();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(105); // default 1:45 in seconds
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Sync duration with mock state if available
  useEffect(() => {
    if (voiceBroadcast.duration) {
      const parts = voiceBroadcast.duration.split(':');
      if (parts.length === 2) {
        const secs = parseInt(parts[0]) * 60 + parseInt(parts[1]);
        setDuration(secs);
      }
    }
  }, [voiceBroadcast.duration]);

  // Fetch protected audio stream as blob and create object URL for preview
  useEffect(() => {
    const loadAudioUrl = async () => {
      try {
        const response = await axios.get('https://whatsappautosend-production.up.railway.app/api/worker/voice/active', {
          headers: {
            'X-API-KEY': 'SECRET_TOKEN_123',
          },
          responseType: 'blob',
        });
        const blobUrl = URL.createObjectURL(response.data);
        if (audioRef.current) {
          audioRef.current.src = blobUrl;
        }
      } catch (err) {
        console.warn('Failed to load active voice stream from backend:', err);
      }
    };
    if (voiceBroadcast.filename && voiceBroadcast.filename !== 'No Active Audio') {
      loadAudioUrl();
    }
  }, [voiceBroadcast.filename]);

  // Handle play/pause toggling
  const handlePlayToggle = () => {
    if (!audioRef.current) return;
    
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch((err) => {
        console.warn('Audio play failed, fallback to simulation:', err);
      });
      simulateTimeUpdate();
    }
    setIsPlaying(!isPlaying);
  };

  const simulateTimeUpdate = () => {
    const interval = setInterval(() => {
      if (audioRef.current && !audioRef.current.paused) {
        setCurrentTime(audioRef.current.currentTime);
      } else {
        setCurrentTime((prev) => {
          if (prev >= duration) {
            setIsPlaying(false);
            clearInterval(interval);
            return 0;
          }
          return prev + 1;
        });
      }
    }, 1000);
  };

  const formatTime = (time: number) => {
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsUploading(true);
      try {
        await uploadAudio(file);
      } finally {
        setIsUploading(false);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('audio/') || file.name.endsWith('.mp3') || file.name.endsWith('.wav'))) {
      setIsUploading(true);
      try {
        await uploadAudio(file);
      } finally {
        setIsUploading(false);
      }
    } else {
      alert('Please upload a valid audio file (MP3 or WAV).');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-lg">
      <div className="mb-xl">
        <h2 className="font-headline-lg text-headline-lg hidden md:block text-on-background">
          Manage Voice Broadcasts
        </h2>
        <h2 className="font-headline-lg-mobile text-headline-lg-mobile md:hidden text-on-background">
          Manage Voice Broadcasts
        </h2>
        <p className="font-body-lg text-body-lg text-on-surface-variant mt-2 max-w-2xl">
          Upload and configure the default voice message broadcasted during automated WhatsApp reminder campaigns.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg">
        {/* Current Audio Card (Bento Style) */}
        <div className="lg:col-span-8 bg-surface-container-lowest rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 p-lg flex flex-col justify-between hover:shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1)] transition-shadow duration-300">
          <div>
            <div className="flex justify-between items-start mb-md">
              <h3 className="font-title-lg text-title-lg text-on-surface flex items-center gap-sm">
                <span className="material-symbols-outlined text-primary">graphic_eq</span>
                Active Broadcast Audio
              </h3>
              <StatusBadge status={voiceBroadcast.filename !== 'No Active Audio' ? 'Live' : 'Inactive'} />
            </div>

            {/* Hidden Native Audio Player */}
            <audio
              ref={audioRef}
              src=""
              onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
              onLoadedMetadata={() => audioRef.current && setDuration(audioRef.current.duration)}
              onEnded={() => setIsPlaying(false)}
            />

            {voiceBroadcast.filename === 'No Active Audio' ? (
              <div className="bg-surface-container-low rounded-lg p-md mb-lg border border-outline-variant/20 flex flex-col items-center justify-center text-center py-xl min-h-[160px]">
                <span className="material-symbols-outlined text-outline text-[40px] mb-xs">music_off</span>
                <h4 className="font-title-md text-title-md text-on-surface mb-xs">No Active Audio</h4>
                <p className="font-body-md text-body-md text-on-surface-variant max-w-auto">
                  There is currently no active voice broadcast file uploaded. Select a WAV or MP3 file on the right to upload.
                </p>
              </div>
            ) : (
              <div className="bg-surface-container-low rounded-lg p-md mb-lg border border-outline-variant/20">
                <div className="flex items-center gap-md">
                  <button
                    onClick={handlePlayToggle}
                    disabled={isRequestPending}
                    className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center hover:bg-primary/90 transition-colors shadow-sm cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[28px] ml-1">
                      {isPlaying ? 'pause' : 'play_arrow'}
                    </span>
                  </button>
                  <div className="flex-grow min-w-0">
                    <div className="flex justify-between mb-xs">
                      <span className="font-label-md text-label-md text-on-surface-variant">
                        {formatTime(currentTime)}
                      </span>
                      <span className="font-label-md text-label-md text-on-surface-variant">
                        {formatTime(duration)}
                      </span>
                    </div>
                    <div className="w-full bg-outline-variant/30 h-1.5 rounded-full overflow-hidden relative">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-100"
                        style={{ width: `${(currentTime / duration) * 100}%` }}
                      ></div>
                    </div>
                    {/* Decorative waveform */}
                    <div className="mt-2 h-8 w-full flex items-center gap-1 opacity-40">
                      <div className="h-1/2 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-3/4 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-full w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-1/4 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-2/3 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-full w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-1/3 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-3/4 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-1/2 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-1/4 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-full w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-1/3 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-3/4 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-1/2 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-1/4 w-1 bg-on-surface-variant rounded"></div>
                      <div className="h-full w-1 bg-on-surface-variant rounded"></div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-md pt-md border-t border-outline-variant/30">
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant mb-xs">File Name</p>
              <p className="font-body-md text-body-md text-on-surface font-medium truncate" title={voiceBroadcast.filename}>
                {voiceBroadcast.filename}
              </p>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant mb-xs">Duration</p>
              <p className="font-body-md text-body-md text-on-surface font-medium">
                {voiceBroadcast.duration}
              </p>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant mb-xs">File Size</p>
              <p className="font-body-md text-body-md text-on-surface font-medium">
                {voiceBroadcast.fileSize}
              </p>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant mb-xs">Last Updated</p>
              <p className="font-body-md text-body-md text-on-surface font-medium">
                {voiceBroadcast.uploadDate}
              </p>
            </div>
          </div>
        </div>

        {/* Upload Section */}
        <div className="lg:col-span-4 bg-surface-container-lowest rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 p-lg flex flex-col">
          <h3 className="font-title-lg text-title-lg text-on-surface mb-md">Replace Audio</h3>
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex-1 border-2 border-dashed rounded-lg flex flex-col items-center justify-center p-lg text-center transition-colors cursor-pointer group min-h-[220px] ${
              isDragging
                ? 'border-primary bg-primary-container/10'
                : 'border-outline-variant/50 bg-surface-container-low hover:bg-surface-container'
            }`}
          >
            <input
              type="file"
              id="audio-upload"
              accept=".mp3,.wav,audio/*"
              className="hidden"
              disabled={isRequestPending}
              onChange={handleFileUpload}
            />
            {isUploading ? (
              <div className="flex flex-col items-center justify-center">
                <span className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mb-md"></span>
                <h4 className="font-title-md text-title-md text-on-surface mb-xs">Uploading Audio...</h4>
                <p className="font-body-md text-body-md text-on-surface-variant text-sm">Please wait while the audio file is being processed.</p>
              </div>
            ) : (
              <label htmlFor="audio-upload" className="cursor-pointer flex flex-col items-center">
                <div className="w-12 h-12 rounded-full bg-surface-container-highest flex items-center justify-center mb-md group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-primary text-[28px]">cloud_upload</span>
                </div>
                <h4 className="font-title-md text-title-md text-on-surface mb-xs">Upload New Audio</h4>
                <p className="font-body-md text-body-md text-on-surface-variant mb-md text-balance text-sm">
                  Drag and drop an MP3 or WAV file here, or click to browse.
                </p>
                <p className="font-label-md text-label-md text-outline">Max file size: 10MB</p>
              </label>
            )}
          </div>
          <Button
            variant="outline"
            className="mt-md"
            icon="mic_external_on"
            disabled={isRequestPending}
            onClick={() => alert('Browser microphone recording simulation.')}
          >
            Record directly in browser
          </Button>
        </div>
      </div>
    </div>
  );
};
