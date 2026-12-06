export interface QueueItem {
  id: string;
  name: string;
  phone: string;
  panchayatSecretaryName?: string;
  panchayatName?: string;
  completionStatus?: string;
  status: 'pending' | 'processing' | 'sent' | 'failed' | 'skipped';
  voiceFile: string;
  sourceRow: string; // e.g. "Row 28"
  sheetName?: string;
  createdAt: string;
  updatedAt: string;
  reason?: string; // used on Logs screen to explain failures or details
  type: string;    // type of message e.g. "Sheet Sync" or "Manual Queue"
  campaign_id?: number;
}

export interface GoogleSheetConfiguration {
  url: string;
  status: 'connected' | 'disconnected' | 'validating';
  lastChecked: string;
  sheetName: string;
  totalRows: number;
  columnsMapped: number;
  pendingReminders: number;
}

export interface VoiceBroadcast {
  filename: string;
  duration: string;
  uploadDate: string;
  fileSize: string;
  status: 'live' | 'inactive';
}

export interface SystemSettings {
  backendUrl: string;
  pollingInterval: number;
  appVersion: string;
  googleSheetUrl: string;
  reminderIntervalHours?: number;
  maxReminderCount?: number;
  enableAutomaticRepeat?: boolean;
  stopAfterPayment?: boolean;
  autoDisableCompletedCampaign?: boolean;
}

export interface BackendHealth {
  backendStatus: 'online' | 'offline';
  workerStatus: 'connected' | 'disconnected';
  currentTime: string;
  connectedDeviceName: string;
  messagesSentToday?: number;
  failedMessages?: number;

  campaignName?: string;
  campaignStatus?: string;
  totalPanchayats?: number;
  completedPanchayats?: number;
  pendingPanchayats?: number;
  reminderCount?: number;
  lastReminderSent?: string;
  nextReminderTime?: string;
  remainingTime?: string;
  automaticSchedulerStatus?: string;
}

export interface Campaign {
  id: number;
  campaign_code: string;
  campaign_name: string;
  campaign_type: string;
  description?: string;
  status: 'Draft' | 'Ready' | 'Running' | 'Waiting' | 'GeneratingQueue' | 'Dispatching' | 'CheckingPayments' | 'Paused' | 'Completed' | 'Cancelled' | 'Failed';
  google_sheet_config_id?: number;
  excel_file_id?: number;
  voice_file_id?: number;
  reminder_interval_value: number;
  reminder_interval_unit: string;
  max_reminders: number;
  scheduler_enabled: boolean;
  total_panchayats: number;
  pending_panchayats: number;
  completed_panchayats: number;
  failed_panchayats: number;
  success_rate: number;
  average_completion_time: number;
  campaign_health: string;
  last_scheduler_run?: string;
  last_successful_scheduler_run?: string;
  last_sheet_sync?: string;
  created_at: string;
  updated_at: string;
  started_at?: string;
  completed_at?: string;
}

export interface CampaignSummary {
  details: Campaign;
  statistics: {
    total: number;
    pending: number;
    completed: number;
    failed: number;
    skipped: number;
    next_reminder_time?: string;
  };
  queue_summary: {
    data: any[];
    total: number;
  };
  history_summary: any[];
  recent_logs: any[];
}
