export interface QueueItem {
  id: string;
  name: string;
  phone: string;
  status: 'pending' | 'processing' | 'sent' | 'failed' | 'skipped';
  voiceFile: string;
  sourceRow: string; // e.g. "Row 28"
  sheetName?: string;
  createdAt: string;
  updatedAt: string;
  reason?: string; // used on Logs screen to explain failures or details
  type: string;    // type of message e.g. "Sheet Sync" or "Manual Queue"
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
}

export interface BackendHealth {
  backendStatus: 'online' | 'offline';
  workerStatus: 'connected' | 'disconnected';
  currentTime: string;
  connectedDeviceName: string;
  messagesSentToday?: number;
  failedMessages?: number;
}
