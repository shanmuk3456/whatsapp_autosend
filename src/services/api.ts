import axios from 'axios';
import type { QueueItem, GoogleSheetConfiguration, VoiceBroadcast, SystemSettings, BackendHealth } from '../types';

let toastHandler: ((message: string, type: 'success' | 'error' | 'info' | 'warning') => void) | null = null;

export const registerToastHandler = (handler: typeof toastHandler) => {
  toastHandler = handler;
};

export const triggerToast = (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
  if (toastHandler) {
    toastHandler(message, type);
  } else {
    console.log(`Toast fallback: [${type}] ${message}`);
  }
};

const api = axios.create({
  baseURL: 'http://localhost:8000',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  config.headers['X-API-KEY'] = 'SECRET_TOKEN_123';
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    let message = 'An unexpected error occurred.';
    
    if (error.code === 'ECONNABORTED') {
      message = 'Request timed out. Please check server performance.';
    } else if (!error.response) {
      message = 'Network error. Please verify backend is running on http://localhost:8000.';
    } else {
      const status = error.response.status;
      const data = error.response.data;
      
      if (status === 401) {
        message = 'Unauthorized access: Invalid API key.';
      } else if (status === 404) {
        message = 'Requested resource not found on server.';
      } else if (status === 422) {
        const details = data.detail;
        if (Array.isArray(details)) {
          message = `Validation Error: ${details.map(d => `${d.loc.join('.')}: ${d.msg}`).join(', ')}`;
        } else {
          message = `Validation Error: ${data.detail || 'Invalid input fields submitted.'}`;
        }
      } else if (status >= 500) {
        message = `Server Error (${status}): ${data.detail || 'Internal server issue occurred.'}`;
      } else if (data && data.detail) {
        message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    }
    
    triggerToast(message, 'error');
    return Promise.reject(error);
  }
);

export const healthService = {
  getHealth: async (): Promise<BackendHealth> => {
    const r = await api.get('/api/health');
    return r.data;
  },
};

export const dashboardService = {
  getDashboardSummary: async () => {
    const r = await api.get('/api/admin/dashboard');
    return r.data;
  },
};

export const excelService = {
  uploadExcel: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const r = await api.post('/api/admin/excel/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return r.data;
  },
  getContacts: async () => {
    return [
      {
        name: 'Sarah Secretary',
        email: 'secretary.komali@gp.gov.in',
        phone: '+919848012345',
        variables: ['GP: Komali', 'Cess: Active'],
        status: 'Valid',
      },
      {
        name: 'Ramesh Secretary',
        email: 'secretary.chinthalapalem@gp.gov.in',
        phone: '+919492857123',
        variables: ['GP: Chinthalapalem', 'Cess: Active'],
        status: 'Valid',
      },
      {
        name: 'Unregistered Panchayat',
        email: 'secretary.unknown@gp.gov.in',
        phone: '999999999 (Missing E.164)',
        variables: [],
        status: 'Invalid',
      },
    ];
  },
};

export const voiceService = {
  uploadAudio: async (file: File): Promise<VoiceBroadcast> => {
    const formData = new FormData();
    formData.append('file', file);
    const r = await api.post('/api/admin/voice/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return {
      filename: r.data.filename,
      duration: r.data.duration,
      uploadDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      fileSize: r.data.fileSize,
      status: 'live',
    };
  },
  getBroadcastAudio: async (): Promise<VoiceBroadcast> => {
    try {
      const summary = await api.get('/api/admin/dashboard');
      const filename = summary.data.currentVoice || 'No Active Audio';
      return {
        filename: filename,
        duration: '01:45',
        uploadDate: 'Oct 12, 2023',
        fileSize: '2.4 MB',
        status: filename !== 'No Active Audio' ? 'live' : 'inactive',
      };
    } catch {
      return {
        filename: 'No Active Audio',
        duration: '00:00',
        uploadDate: '-',
        fileSize: '-',
        status: 'inactive',
      };
    }
  },
};

export const sheetService = {
  getConfig: async (): Promise<GoogleSheetConfiguration> => {
    try {
      const summary = await api.get('/api/admin/dashboard');
      const status = summary.data.currentGoogleSheet !== 'Not Configured' ? 'connected' : 'disconnected';
      
      const stored = localStorage.getItem('whatsapp_settings');
      let sheetUrl = '';
      if (stored) {
        sheetUrl = JSON.parse(stored).googleSheetUrl || '';
      }
      
      return {
        url: sheetUrl,
        status: status as any,
        lastChecked: summary.data.lastQueueGeneration || 'Never',
        sheetName: summary.data.currentGoogleSheet || 'Sheet1',
        totalRows: 1245,
        columnsMapped: 4,
        pendingReminders: summary.data.queueCount,
      };
    } catch {
      return {
        url: '',
        status: 'disconnected',
        lastChecked: 'Never',
        sheetName: 'Not Configured',
        totalRows: 0,
        columnsMapped: 0,
        pendingReminders: 0,
      };
    }
  },
  validateUrl: async (url: string, sheetName: string = 'Sheet1') => {
    const r = await api.post('/api/admin/sheet/configure', {
      spreadsheet_url: url,
      sheet_name: sheetName,
    });
    return r.data.status === 'connected';
  },
  getPreviewRows: async () => {
    return [
      { name: 'Komali GP', phone: '+91 9848012345', template: 'Library Cess balance pending: Rs. 1,250', time: 'Just now', status: 'Ready' },
      { name: 'Chinthalapalem GP', phone: '+91 9492857123', template: 'Library Cess balance pending: Rs. 381.52', time: 'Just now', status: 'Ready' },
      { name: 'Anaparthi GP', phone: '+91 9849012345', template: 'Library Cess balance: Rs. 0.00', time: 'Just now', status: 'Skipped (Balance=0)' },
    ];
  },
};

export const queueService = {
  getQueue: async (): Promise<QueueItem[]> => {
    const r = await api.get('/api/admin/queue');
    return r.data.map((item: any) => ({
      id: String(item.id),
      name: item.name,
      phone: item.phone,
      status: item.status,
      voiceFile: item.voiceFile || 'N/A',
      sourceRow: item.sourceRow,
      sheetName: item.sheetName,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      type: 'Sheet Sync',
    }));
  },
  clearQueue: async (): Promise<void> => {
    await api.delete('/api/admin/queue');
  },
  generateQueue: async () => {
    const r = await api.post('/api/admin/queue/generate');
    return r.data;
  },
  runQueue: async () => {
    const r = await api.post('/api/admin/queue/generate');
    return r.data;
  },
};

export const logsService = {
  getLogs: async (page: number = 1, search?: string): Promise<{ data: QueueItem[], totalEntries: number }> => {
    const params: any = { page };
    if (search) {
      params.search = search;
    }
    const r = await api.get('/api/admin/logs', { params });
    
    const mappedLogs = r.data.data.map((item: any) => ({
      id: String(item.id),
      name: item.name,
      phone: item.phone,
      status: item.status,
      voiceFile: 'N/A',
      sourceRow: 'N/A',
      createdAt: item.createdAt,
      updatedAt: item.createdAt,
      reason: item.reason,
      type: item.type || 'System Event',
    }));
    
    return {
      data: mappedLogs,
      totalEntries: r.data.totalEntries,
    };
  },
};

export const settingsService = {
  getSettings: async (): Promise<SystemSettings> => {
    const stored = localStorage.getItem('whatsapp_settings');
    if (stored) {
      return JSON.parse(stored);
    }
    return {
      backendUrl: 'http://localhost:8000',
      pollingInterval: 15,
      appVersion: 'v2.4.1 (Stable Release)',
      googleSheetUrl: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
    };
  },
  saveSettings: async (settings: SystemSettings): Promise<void> => {
    await api.post('/api/admin/settings', {
      id: 1,
      backend_url: settings.backendUrl,
      polling_interval: settings.pollingInterval,
      app_version: settings.appVersion || 'v2.4.1 (Stable Release)',
      queue_gen_interval: 6,
    });
    localStorage.setItem('whatsapp_settings', JSON.stringify(settings));
  },
  testConnection: async (url: string): Promise<boolean> => {
    try {
      const r = await axios.get(`${url}/api/health`, { timeout: 3000 });
      return r.status === 200 && r.data.backendStatus === 'online';
    } catch {
      return false;
    }
  },
};
