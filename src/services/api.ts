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

const BASE_URL = 'https://whatsapp-autosend-backend.onrender.com';

async function request<T = any>(
  path: string,
  options: {
    method?: string;
    params?: Record<string, any>;
    body?: any;
    headers?: Record<string, string>;
    timeout?: number;
  } = {}
): Promise<{ data: T }> {
  const { method = 'GET', params, body, headers = {}, timeout = 15000 } = options;
  let url = path.startsWith('http') ? path : `${BASE_URL}${path}`;

  if (params) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) search.append(k, String(v));
    });
    const qs = search.toString();
    if (qs) url += (url.includes('?') ? '&' : '?') + qs;
  }

  const reqHeaders: Record<string, string> = {
    'X-API-KEY': 'SECRET_TOKEN_123',
    ...headers,
  };

  let reqBody: any = body;
  if (body && !(body instanceof FormData) && typeof body === 'object') {
    reqHeaders['Content-Type'] = 'application/json';
    reqBody = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      body: reqBody,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      let errData: any;
      try {
        errData = await res.json();
      } catch {
        errData = {};
      }
      let message = `Server Error (${res.status})`;
      if (res.status === 401) message = 'Unauthorized access: Invalid API key.';
      else if (res.status === 404) message = 'Requested resource not found on server.';
      else if (res.status === 422) {
        const details = errData.detail;
        message = Array.isArray(details)
          ? `Validation Error: ${details.map((d: any) => `${d.loc.join('.')}: ${d.msg}`).join(', ')}`
          : `Validation Error: ${errData.detail || 'Invalid input fields submitted.'}`;
      } else if (errData && errData.detail) {
        message = typeof errData.detail === 'string' ? errData.detail : JSON.stringify(errData.detail);
      }
      triggerToast(message, 'error');
      const err = new Error(message) as any;
      err.response = { status: res.status, data: errData };
      throw err;
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      return { data: json };
    }
    const text = await res.text();
    return { data: text as any };
  } catch (err: any) {
    clearTimeout(timer);
    if (err.name === 'AbortError') {
      const msg = 'Request timed out. Please check server performance.';
      triggerToast(msg, 'error');
      throw new Error(msg);
    }
    if (!err.response) {
      const msg = `Network error. Please verify backend is running on ${BASE_URL}.`;
      triggerToast(msg, 'error');
      throw new Error(msg);
    }
    throw err;
  }
}

const api = {
  get: <T = any>(path: string, config?: { params?: any; headers?: any; timeout?: number }) =>
    request<T>(path, { method: 'GET', ...config }),
  post: <T = any>(path: string, body?: any, config?: { params?: any; headers?: any; timeout?: number }) =>
    request<T>(path, { method: 'POST', body, ...config }),
  put: <T = any>(path: string, body?: any, config?: { params?: any; headers?: any; timeout?: number }) =>
    request<T>(path, { method: 'PUT', body, ...config }),
  delete: <T = any>(path: string, config?: { params?: any; headers?: any; timeout?: number }) =>
    request<T>(path, { method: 'DELETE', ...config }),
};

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
        backendUrl: 'https://whatsapp-autosend-backend.onrender.com',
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
      const r = await api.get(`${url}/api/health`, { timeout: 3000 });
      return r.data && r.data.backendStatus === 'online';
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
