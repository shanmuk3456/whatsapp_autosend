import axios from 'axios';
import type { QueueItem, GoogleSheetConfiguration, VoiceBroadcast, SystemSettings, BackendHealth, Campaign, CampaignSummary } from '../types';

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
  baseURL: 'https://whatsappautosend-production.up.railway.app',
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
      message = 'Network error. Please verify backend is running on https://whatsappautosend-production.up.railway.app.';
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
    const r = await api.get('/api/admin/excel/contacts');
    return r.data;
  },
  getActiveExcel: async () => {
    const r = await api.get('/api/admin/excel/active');
    return r.data;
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
      const r = await api.get('/api/admin/voice/active');
      if (!r.data) {
        return {
          filename: 'No Active Audio',
          duration: '00:00',
          uploadDate: '-',
          fileSize: '-',
          status: 'inactive',
        };
      }
      return {
        filename: r.data.filename,
        duration: r.data.duration,
        uploadDate: new Date(r.data.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        fileSize: r.data.filesize,
        status: r.data.is_active ? 'live' : 'inactive',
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
      const r = await api.get('/api/admin/sheet/config');
      if (!r.data) {
        return {
          url: '',
          status: 'disconnected',
          lastChecked: 'Never',
          sheetName: 'Not Configured',
          totalRows: 0,
          columnsMapped: 4,
          pendingReminders: 0,
        };
      }
      return {
        url: r.data.spreadsheet_url,
        status: r.data.status,
        lastChecked: r.data.last_checked !== 'Never' ? new Date(r.data.last_checked).toLocaleString() : 'Never',
        sheetName: r.data.sheet_name,
        totalRows: r.data.total_rows,
        columnsMapped: 4,
        pendingReminders: r.data.pending_payments,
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
    try {
      const r = await api.get('/api/admin/queue');
      return r.data.slice(0, 15).map((q: any) => ({
        name: q.name,
        phone: q.phone,
        template: `Cess reminder queued. Source: ${q.sheetName || 'Sheet'}`,
        time: q.createdAt ? new Date(q.createdAt).toLocaleTimeString() : 'Ready',
        status: q.status === 'sent' ? 'Sent' : q.status === 'failed' ? 'Failed' : 'Ready'
      }));
    } catch {
      return [];
    }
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
  generateQueue: async (campaignId?: number) => {
    const r = await api.post('/api/admin/queue/generate', null, {
      params: campaignId ? { campaign_id: campaignId } : undefined
    });
    return r.data;
  },
  runQueue: async () => {
    const r = await api.post('/api/admin/queue/generate');
    return r.data;
  },
};


export const logsService = {
  getLogs: async (page: number = 1, search?: string, campaignId?: number): Promise<{ data: QueueItem[], totalEntries: number }> => {
    const params: any = { page };
    if (search) {
      params.search = search;
    }
    if (campaignId) {
      params.campaign_id = campaignId;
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
    try {
      const res = await api.get('/api/admin/settings');
      return {
        backendUrl: res.data.backend_url,
        pollingInterval: res.data.polling_interval,
        appVersion: res.data.app_version,
        googleSheetUrl: '',
        reminderIntervalHours: res.data.reminder_interval_hours,
        maxReminderCount: res.data.max_reminder_count,
        enableAutomaticRepeat: res.data.enable_automatic_repeat,
        stopAfterPayment: res.data.stop_after_payment,
        autoDisableCompletedCampaign: res.data.auto_disable_completed_campaign
      };
    } catch {
      return {
        backendUrl: 'https://whatsappautosend-production.up.railway.app',
        pollingInterval: 15,
        appVersion: 'v2.4.1 (Stable Release)',
        googleSheetUrl: '',
        reminderIntervalHours: 6,
        maxReminderCount: 4,
        enableAutomaticRepeat: true,
        stopAfterPayment: true,
        autoDisableCompletedCampaign: true
      };
    }
  },
  saveSettings: async (settings: SystemSettings): Promise<void> => {
    await api.post('/api/admin/settings', {
      id: 1,
      backend_url: settings.backendUrl,
      polling_interval: settings.pollingInterval,
      app_version: settings.appVersion || 'v2.4.1 (Stable Release)',
      queue_gen_interval: 6,
      reminder_interval_hours: settings.reminderIntervalHours ?? 6,
      max_reminder_count: settings.maxReminderCount ?? 4,
      enable_automatic_repeat: settings.enableAutomaticRepeat ?? true,
      stop_after_payment: settings.stopAfterPayment ?? true,
      auto_disable_completed_campaign: settings.autoDisableCompletedCampaign ?? true
    });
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

export const campaignService = {
  getCampaigns: async (): Promise<Campaign[]> => {
    const r = await api.get('/api/admin/campaigns');
    return r.data;
  },
  createCampaign: async (campaign: any): Promise<Campaign> => {
    const r = await api.post('/api/admin/campaigns', campaign);
    return r.data;
  },
  updateCampaign: async (id: number, campaign: any): Promise<Campaign> => {
    const r = await api.put(`/api/admin/campaigns/${id}`, campaign);
    return r.data;
  },
  deleteCampaign: async (id: number): Promise<void> => {
    await api.delete(`/api/admin/campaigns/${id}`);
  },
  getCampaignSummary: async (id: number): Promise<CampaignSummary> => {
    const r = await api.get(`/api/admin/campaigns/${id}/summary`);
    return r.data;
  },
  startCampaign: async (id: number): Promise<Campaign> => {
    const r = await api.post(`/api/admin/campaigns/${id}/start`);
    return r.data;
  },
  pauseCampaign: async (id: number): Promise<Campaign> => {
    const r = await api.post(`/api/admin/campaigns/${id}/pause`);
    return r.data;
  },
  resumeCampaign: async (id: number): Promise<Campaign> => {
    const r = await api.post(`/api/admin/campaigns/${id}/resume`);
    return r.data;
  },
  stopCampaign: async (id: number): Promise<Campaign> => {
    const r = await api.post(`/api/admin/campaigns/${id}/stop`);
    return r.data;
  },
  runCampaignNow: async (id: number): Promise<Campaign> => {
    const r = await api.post(`/api/admin/campaigns/${id}/run-now`);
    return r.data;
  },
};
