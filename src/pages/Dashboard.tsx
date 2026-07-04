import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { Card, Button, StatusBadge } from '../components/UI';

export const Dashboard: React.FC = () => {
  const {
    health,
    sheetConfig,
    voiceBroadcast,
    queue,
    runQueue,
    generateQueue,
    uploadExcel,
    uploadAudio,
    refreshDashboard,
    isRequestPending,
  } = useApp();

  const [isExcelUploading, setIsExcelUploading] = useState(false);
  const [isVoiceUploading, setIsVoiceUploading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const voiceInputRef = useRef<HTMLInputElement>(null);

  // Statistics derived from queue state and health metrics
  const sentCount = health.messagesSentToday !== undefined ? health.messagesSentToday : queue.filter((item) => item.status === 'sent').length;
  const pendingCount = queue.filter((item) => item.status === 'pending').length;

  // Initial refresh of dashboard stats on mount. Central loop in context handles subsequent cycles.
  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  const handleUploadExcelClick = () => {
    excelInputRef.current?.click();
  };

  const handleUploadVoiceClick = () => {
    voiceInputRef.current?.click();
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsExcelUploading(true);
      try {
        await uploadExcel(file);
      } finally {
        setIsExcelUploading(false);
      }
    }
  };

  const handleVoiceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsVoiceUploading(true);
      try {
        await uploadAudio(file);
      } finally {
        setIsVoiceUploading(false);
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header & Quick Actions */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">Overview</h2>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Monitor system status and recent activity.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="file"
            ref={excelInputRef}
            className="hidden"
            accept=".xlsx,.xls"
            onChange={handleExcelFileChange}
          />
          <input
            type="file"
            ref={voiceInputRef}
            className="hidden"
            accept=".mp3,.wav,audio/*"
            onChange={handleVoiceFileChange}
          />
          <Button
            variant="outline"
            icon="upload_file"
            isLoading={isExcelUploading}
            disabled={isRequestPending}
            onClick={handleUploadExcelClick}
          >
            {isExcelUploading ? 'Uploading...' : 'Upload Excel'}
          </Button>
          <Button
            variant="outline"
            icon="volume_up"
            isLoading={isVoiceUploading}
            disabled={isRequestPending}
            onClick={handleUploadVoiceClick}
          >
            {isVoiceUploading ? 'Uploading...' : 'Upload Voice'}
          </Button>
          <Button
            variant="outline"
            icon="queue"
            isLoading={isGenerating}
            disabled={isRequestPending}
            onClick={async () => {
              setIsGenerating(true);
              try {
                await generateQueue();
              } finally {
                setIsGenerating(false);
              }
            }}
          >
            {isGenerating ? 'Generating...' : 'Generate Queue'}
          </Button>
          <Button
            variant="primary"
            icon="play_arrow"
            isLoading={isRunning}
            disabled={isRequestPending}
            onClick={async () => {
              setIsRunning(true);
              try {
                await runQueue();
              } finally {
                setIsRunning(false);
              }
            }}
          >
            {isRunning ? 'Running...' : 'Run Now'}
          </Button>
        </div>
      </div>

      {/* Bento Grid: Status & Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Backend Status */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow card-hover flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-primary-container/20 rounded-lg text-primary">
              <span className="material-symbols-outlined">dns</span>
            </div>
            <StatusBadge status={health.backendStatus === 'online' ? 'Online' : 'Offline'} />
          </div>
          <div>
            <h3 className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Backend Status
            </h3>
            <p className="font-title-lg text-title-lg text-on-surface mt-1">Operational</p>
          </div>
        </div>

        {/* Android Device */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow card-hover flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-primary-container/20 rounded-lg text-primary">
              <span className="material-symbols-outlined">smartphone</span>
            </div>
            <StatusBadge status="Connected" />
          </div>
          <div>
            <h3 className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Android Device
            </h3>
            <p className="font-title-lg text-title-lg text-on-surface mt-1">
              {health.connectedDeviceName}
            </p>
          </div>
        </div>

        {/* Google Sheet */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow card-hover flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-secondary-container/30 rounded-lg text-secondary">
              <span className="material-symbols-outlined">table_chart</span>
            </div>
            <StatusBadge status="Synced" />
          </div>
          <div>
            <h3 className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Google Sheet
            </h3>
            <p className="font-title-lg text-title-lg text-on-surface mt-1">Updated 2m ago</p>
          </div>
        </div>

        {/* Queue Status */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow card-hover flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-surface-container-highest rounded-lg text-on-surface-variant">
              <span className="material-symbols-outlined">schedule</span>
            </div>
            <StatusBadge status={pendingCount > 0 ? 'Active' : 'Idle'} />
          </div>
          <div>
            <h3 className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Queue Status
            </h3>
            <p className="font-title-lg text-title-lg text-on-surface mt-1">
              {pendingCount > 0 ? `${pendingCount} Pending` : 'Waiting'}
            </p>
          </div>
        </div>
      </div>

      {/* Secondary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow flex items-center gap-6">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-primary text-3xl">send</span>
          </div>
          <div>
            <p className="font-label-lg text-label-lg text-on-surface-variant">Messages Sent Today</p>
            <p className="font-display-lg text-display-lg text-on-surface">{sentCount.toLocaleString()}</p>
          </div>
        </div>
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow flex items-center gap-6">
          <div className="w-16 h-16 rounded-full bg-tertiary/10 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-tertiary text-3xl">hourglass_empty</span>
          </div>
          <div>
            <p className="font-label-lg text-label-lg text-on-surface-variant">Pending in Queue</p>
            <p className="font-display-lg text-display-lg text-on-surface">{pendingCount}</p>
          </div>
        </div>
      </div>

      {/* Architectural Additions: Current Config details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Current Google Sheet */}
        <Card title="Current Google Sheet" icon="description" iconColorClass="text-secondary">
          <div className="space-y-md">
            <div className="flex justify-between items-center">
              <span className="font-label-lg text-label-lg text-on-surface-variant">Sheet Name:</span>
              <span className="font-body-md text-body-md text-on-surface font-semibold">
                {sheetConfig.sheetName}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="font-label-lg text-label-lg text-on-surface-variant">Last Sync Time:</span>
              <span className="font-body-md text-body-md text-on-surface font-semibold">
                {sheetConfig.lastChecked}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="font-label-lg text-label-lg text-on-surface-variant">Sync Status:</span>
              <StatusBadge status={sheetConfig.status === 'connected' ? 'Synced' : 'Offline'} />
            </div>
            <div className="text-xs text-on-surface-variant border-t border-outline-variant/20 pt-sm truncate">
              {sheetConfig.url}
            </div>
          </div>
        </Card>

        {/* Card 2: Current Voice Broadcast */}
        <Card title="Current Voice Broadcast" icon="graphic_eq" iconColorClass="text-primary">
          <div className="space-y-md">
            <div className="flex justify-between items-center">
              <span className="font-label-lg text-label-lg text-on-surface-variant">Filename:</span>
              <span className="font-body-md text-body-md text-on-surface font-semibold truncate max-w-[200px]" title={voiceBroadcast.filename}>
                {voiceBroadcast.filename}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="font-label-lg text-label-lg text-on-surface-variant">Duration:</span>
              <span className="font-body-md text-body-md text-on-surface font-semibold">
                {voiceBroadcast.duration}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="font-label-lg text-label-lg text-on-surface-variant">Upload Date:</span>
              <span className="font-body-md text-body-md text-on-surface font-semibold">
                {voiceBroadcast.uploadDate}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="font-label-lg text-label-lg text-on-surface-variant">Audio Status:</span>
              <StatusBadge status="Live" />
            </div>
          </div>
        </Card>
      </div>

      {/* Timeline / Activity */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/30 card-shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-outline-variant/30 bg-surface-container-highest/30">
          <h3 className="font-title-md text-title-md text-on-surface">Latest Activity</h3>
        </div>
        <div className="p-6">
          <div className="relative border-l border-outline-variant/50 ml-3 space-y-8">
            {/* Item 1 */}
            <div className="relative pl-6">
              <span className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-primary border-2 border-surface-container-lowest"></span>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1">
                <div>
                  <h4 className="font-label-lg text-label-lg text-on-surface font-semibold">
                    Batch processing completed
                  </h4>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                    Successfully sent {queue.filter(item => item.status === 'sent').length + 250} messages to WhatsApp list.
                  </p>
                </div>
                <span className="font-label-md text-label-md text-on-surface-variant shrink-0">
                  10:45 AM
                </span>
              </div>
            </div>
            {/* Item 2 */}
            <div className="relative pl-6">
              <span className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-secondary-container border-2 border-surface-container-lowest"></span>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1">
                <div>
                  <h4 className="font-label-lg text-label-lg text-on-surface font-semibold">
                    Google Sheet Synced
                  </h4>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                    Detected {sheetConfig.pendingReminders} new rows in '{sheetConfig.sheetName}'.
                  </p>
                </div>
                <span className="font-label-md text-label-md text-on-surface-variant shrink-0">
                  10:30 AM
                </span>
              </div>
            </div>
            {/* Item 3 */}
            <div className="relative pl-6">
              <span className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-surface-variant border-2 border-surface-container-lowest"></span>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1">
                <div>
                  <h4 className="font-label-lg text-label-lg text-on-surface font-semibold">
                    System Started
                  </h4>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                    Backend service initialized and connected to device.
                  </p>
                </div>
                <span className="font-label-md text-label-md text-on-surface-variant shrink-0">
                  08:00 AM
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
