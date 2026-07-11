import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import { Card, Button, StatusBadge } from '../components/UI';
import { logsService } from '../services/api';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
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
    pauseCampaign,
    resumeCampaign,
    stopCampaign,
    campaigns,
  } = useApp();

  const [isExcelUploading, setIsExcelUploading] = useState(false);
  const [isVoiceUploading, setIsVoiceUploading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isPausing, setIsPausing] = useState(false);
  const [isResuming, setIsResuming] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [dashboardLogs, setDashboardLogs] = useState<any[]>([]);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const voiceInputRef = useRef<HTMLInputElement>(null);
  const activeCampaign = campaigns.find(c => c.status === 'Running' || c.status === 'Paused') || campaigns[0];

  // Statistics derived from queue state and health metrics
  const sentCount = health.messagesSentToday !== undefined ? health.messagesSentToday : queue.filter((item) => item.status === 'sent').length;
  const pendingCount = queue.filter((item) => item.status === 'pending').length;

  // Initial refresh of dashboard stats on mount. Central loop in context handles subsequent cycles.
  useEffect(() => {
    refreshDashboard();
    
    const fetchLogs = async () => {
      try {
        const res = await logsService.getLogs(1);
        setDashboardLogs(res.data || []);
      } catch (err) {
        console.error('Failed to load logs for dashboard:', err);
      }
    };
    fetchLogs();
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
                await generateQueue(activeCampaign?.id);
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

      {/* Campaign Management Control Panel */}
      <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow">
        {!activeCampaign ? (
          <div className="text-center py-6 flex flex-col items-center justify-center">
            <span className="material-symbols-outlined text-[40px] text-outline mb-xs">campaign</span>
            <h4 className="font-title-md text-title-md text-on-surface mb-xs">No Active Campaigns</h4>
            <p className="font-body-md text-body-md text-on-surface-variant mb-md max-w-auto mx-auto text-sm leading-relaxed">
              There is currently no running or paused campaign. Create or run a campaign on the Campaigns page.
            </p>
            <Button
              variant="primary"
              icon="arrow_forward"
              onClick={() => navigate('/campaigns')}
            >
              Go to Campaigns
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-outline-variant/20 pb-4 mb-6 gap-4">
              <div>
                <h3 className="font-title-lg text-title-lg text-on-surface flex items-center gap-sm">
                  <span className="material-symbols-outlined text-primary text-[28px]">campaign</span>
                  Campaign Control Panel
                </h3>
                <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                  Active Campaign: <span className="font-semibold text-on-surface">{activeCampaign.campaign_code} - {activeCampaign.campaign_name}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeCampaign.status === 'Paused' ? (
                  <Button
                    variant="primary"
                    icon="play_arrow"
                    isLoading={isResuming}
                    disabled={isRequestPending}
                    onClick={async () => {
                      setIsResuming(true);
                      try { await resumeCampaign(activeCampaign.id); } finally { setIsResuming(false); }
                    }}
                  >
                    Resume Campaign
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    icon="pause"
                    isLoading={isPausing}
                    disabled={isRequestPending || activeCampaign.status === 'Cancelled' || activeCampaign.status === 'Completed'}
                    onClick={async () => {
                      setIsPausing(true);
                      try { await pauseCampaign(activeCampaign.id); } finally { setIsPausing(false); }
                    }}
                  >
                    Pause Campaign
                  </Button>
                )}
                <Button
                  variant="outline"
                  icon="stop"
                  isLoading={isStopping}
                  disabled={isRequestPending || activeCampaign.status === 'Cancelled' || activeCampaign.status === 'Completed'}
                  onClick={async () => {
                    setIsStopping(true);
                    try { await stopCampaign(activeCampaign.id); } finally { setIsStopping(false); }
                  }}
                  className="text-error border-error/30 hover:bg-error/5"
                >
                  Stop Campaign
                </Button>
                <Button
                  variant="outline"
                  icon="update"
                  isLoading={isGenerating}
                  disabled={isRequestPending || activeCampaign.status === 'Cancelled' || activeCampaign.status === 'Completed'}
                  onClick={async () => {
                    setIsGenerating(true);
                    try {
                      await generateQueue(activeCampaign.id);
                    } finally {
                      setIsGenerating(false);
                    }
                  }}
                >
                  Generate Now
                </Button>
              </div>
            </div>

            {/* File Missing Error Callout Banner */}
            {activeCampaign.status === 'Failed' && (
              <div className="mb-6 p-4 bg-error-container/20 border border-error-container/40 rounded-xl text-on-error-container text-sm flex items-start gap-3">
                <span className="material-symbols-outlined text-error shrink-0">error</span>
                <div>
                  <h4 className="font-semibold text-error mb-0.5">Campaign Execution Failed</h4>
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    {activeCampaign.campaign_health === 'Missing Excel File'
                      ? 'Campaign failed: Active Excel file is missing. Please upload the file again.'
                      : activeCampaign.campaign_health === 'Missing Voice File'
                      ? 'Campaign failed: Active Voice file is missing. Please upload the file again.'
                      : `Campaign failed: ${activeCampaign.campaign_health}`}
                  </p>
                </div>
              </div>
            )}

            {/* Campaign Metrics grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <div className="space-y-1">
                <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Campaign Status</span>
                <div className="flex items-center gap-sm">
                  <StatusBadge
                    status={
                      activeCampaign.status === 'Running' || activeCampaign.status === 'Waiting' || activeCampaign.status === 'Dispatching' || activeCampaign.status === 'GeneratingQueue' || activeCampaign.status === 'CheckingPayments' ? 'Live' :
                      activeCampaign.status === 'Paused' ? 'Warning' :
                      activeCampaign.status === 'Completed' ? 'Completed' :
                      activeCampaign.status === 'Failed' ? 'failed' : 'Stopped'
                    }
                    label={activeCampaign.status}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Reminder Count</span>
                <span className="block font-title-lg text-title-lg text-on-surface font-semibold">
                  {health.reminderCount !== undefined ? `${health.reminderCount} Sent` : '--'}
                </span>
              </div>
              <div className="space-y-1">
                <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Last Reminder</span>
                <span className="block font-title-md text-title-md text-on-surface truncate" title={health.lastReminderSent || 'Never'}>
                  {health.lastReminderSent || 'Never'}
                </span>
              </div>
              <div className="space-y-1">
                <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Next Reminder / Remaining</span>
                <span className="block font-title-md text-title-md text-primary font-semibold truncate" title={health.nextReminderTime || 'Never'}>
                  {health.nextReminderTime ? `${health.nextReminderTime} (${health.remainingTime || 'calculating...'})` : '--'}
                </span>
              </div>
            </div>

            {/* Progress bar */}
            {health.campaignName && (
              <div className="mt-6 pt-6 border-t border-outline-variant/20">
                <div className="flex justify-between items-center mb-2">
                  <span className="font-label-lg text-label-lg text-on-surface-variant">Campaign Progress</span>
                  <span className="font-body-md text-body-md text-on-surface font-semibold">
                    {health.completedPanchayats || 0} / {health.totalPanchayats || 0} Paid
                  </span>
                </div>
                <div className="w-full bg-surface-container-high h-3 rounded-full overflow-hidden">
                  <div
                    className="bg-primary h-full transition-all duration-500"
                    style={{
                      width: `${health.totalPanchayats ? ((health.completedPanchayats || 0) / health.totalPanchayats) * 100 : 0}%`
                    }}
                  />
                </div>
                <div className="flex justify-between items-center mt-3 text-xs text-on-surface-variant">
                  <span>Completed: {health.completedPanchayats || 0}</span>
                  <span>Pending: {health.pendingPanchayats || 0}</span>
                  <span>Auto-Scheduler: <span className="font-semibold text-primary">{health.automaticSchedulerStatus || 'Enabled'}</span></span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Campaign Statistics Overview Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-surface-container-lowest p-sm px-md rounded-xl border border-outline-variant/30 card-shadow flex items-center justify-between">
          <div>
            <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Total Campaigns</span>
            <span className="block font-display-sm text-display-sm text-on-surface font-semibold mt-1">{campaigns.length}</span>
          </div>
          <span className="material-symbols-outlined text-primary text-[28px]">folder</span>
        </div>
        <div className="bg-surface-container-lowest p-sm px-md rounded-xl border border-outline-variant/30 card-shadow flex items-center justify-between">
          <div>
            <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Running</span>
            <span className="block font-display-sm text-display-sm text-primary font-semibold mt-1">{campaigns.filter(c => c.status === 'Running').length}</span>
          </div>
          <span className="material-symbols-outlined text-primary text-[28px]">play_circle</span>
        </div>
        <div className="bg-surface-container-lowest p-sm px-md rounded-xl border border-outline-variant/30 card-shadow flex items-center justify-between">
          <div>
            <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Paused</span>
            <span className="block font-display-sm text-display-sm text-outline font-semibold mt-1">{campaigns.filter(c => c.status === 'Paused').length}</span>
          </div>
          <span className="material-symbols-outlined text-outline text-[28px]">pause_circle</span>
        </div>
        <div className="bg-surface-container-lowest p-sm px-md rounded-xl border border-outline-variant/30 card-shadow flex items-center justify-between">
          <div>
            <span className="block font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Completed</span>
            <span className="block font-display-sm text-display-sm text-secondary font-semibold mt-1">{campaigns.filter(c => c.status === 'Completed').length}</span>
          </div>
          <span className="material-symbols-outlined text-secondary text-[28px]">check_circle</span>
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
            <StatusBadge status={health.workerStatus === 'connected' ? 'Live' : 'Offline'} label={health.workerStatus === 'connected' ? 'Connected' : 'Offline'} />
          </div>
          <div>
            <h3 className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Android Device
            </h3>
            <p className="font-title-lg text-title-lg text-on-surface mt-1 truncate" title={health.connectedDeviceName || 'Disconnected'}>
              {health.connectedDeviceName || 'Disconnected'}
            </p>
          </div>
        </div>

        {/* Google Sheet */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 card-shadow card-hover flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-secondary-container/30 rounded-lg text-secondary">
              <span className="material-symbols-outlined">table_chart</span>
            </div>
            <StatusBadge status={sheetConfig.status === 'connected' ? 'Live' : 'Offline'} label={sheetConfig.status === 'connected' ? 'Synced' : 'Offline'} />
          </div>
          <div>
            <h3 className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Google Sheet
            </h3>
            <p className="font-title-lg text-title-lg text-on-surface mt-1 truncate" title={sheetConfig.sheetName || 'Not Configured'}>
              {sheetConfig.sheetName || 'Not Configured'}
            </p>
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
              <StatusBadge status={voiceBroadcast.status === 'live' ? 'Live' : 'Inactive'} label={voiceBroadcast.status === 'live' ? 'Live' : 'Inactive'} />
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
            {dashboardLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="relative pl-6">
                <span className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full border-2 border-surface-container-lowest ${
                  log.status === 'sent' ? 'bg-primary' :
                  log.status === 'failed' ? 'bg-error' : 'bg-surface-variant'
                }`}></span>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1">
                  <div>
                    <h4 className="font-label-lg text-label-lg text-on-surface font-semibold">
                      {log.name || 'System Event'} - {log.type}
                    </h4>
                    <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                      {log.reason}
                    </p>
                  </div>
                  <span className="font-label-md text-label-md text-on-surface-variant shrink-0 font-mono text-xs">
                    {log.createdAt}
                  </span>
                </div>
              </div>
            ))}
            {dashboardLogs.length === 0 && (
              <p className="text-xs text-on-surface-variant italic p-4">No recent activity logs available.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
