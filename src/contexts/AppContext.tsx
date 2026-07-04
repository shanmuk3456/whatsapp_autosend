import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { QueueItem, GoogleSheetConfiguration, VoiceBroadcast, SystemSettings, BackendHealth } from '../types';
import {
  healthService,
  settingsService,
  queueService,
  sheetService,
  excelService,
  voiceService,
  dashboardService,
  registerToastHandler,
  triggerToast,
} from '../services/api';

interface ToastInfo {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface AppContextProps {
  settings: SystemSettings;
  health: BackendHealth;
  voiceBroadcast: VoiceBroadcast;
  sheetConfig: GoogleSheetConfiguration;
  queue: QueueItem[];
  logs: QueueItem[];
  contacts: any[];
  sheetPreview: any[];
  isLoading: boolean;
  isRequestPending: boolean;
  
  refreshHealth: () => Promise<void>;
  updateSettings: (newSettings: SystemSettings) => Promise<void>;
  testConnection: (url: string) => Promise<boolean>;
  validateSheet: (url: string, sheetName?: string) => Promise<boolean>;
  uploadExcel: (file: File) => Promise<void>;
  uploadAudio: (file: File) => Promise<void>;
  clearQueue: () => Promise<void>;
  runQueue: () => Promise<void>;
  generateQueue: () => Promise<any>;
  refreshQueue: () => Promise<void>;
  refreshDashboard: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

const AppContext = createContext<AppContextProps | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SystemSettings>({
    backendUrl: 'http://localhost:8000',
    pollingInterval: 15,
    appVersion: 'v2.4.1 (Stable Release)',
    googleSheetUrl: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
  });
  
  const [health, setHealth] = useState<BackendHealth>({
    backendStatus: 'online',
    workerStatus: 'connected',
    currentTime: '',
    connectedDeviceName: 'Pixel 7 Pro',
  });
  
  const [voiceBroadcast, setVoiceBroadcast] = useState<VoiceBroadcast>({
    filename: 'No Active Audio',
    duration: '00:00',
    uploadDate: '-',
    fileSize: '-',
    status: 'inactive',
  });
  
  const [sheetConfig, setSheetConfig] = useState<GoogleSheetConfiguration>({
    url: '',
    status: 'disconnected',
    lastChecked: 'Never',
    sheetName: 'Sheet1',
    totalRows: 1245,
    columnsMapped: 4,
    pendingReminders: 0,
  });

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [logs] = useState<QueueItem[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [sheetPreview, setSheetPreview] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRequestPending, setIsRequestPending] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastInfo[]>([]);

  // Toast notifier
  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    const id = Date.now().toString() + Math.random().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  // Register Toast handler inside API Axios client
  useEffect(() => {
    registerToastHandler((message, type) => {
      showToast(message, type);
    });
  }, [showToast]);

  // Refresh Queue
  const refreshQueue = useCallback(async () => {
    try {
      const loadedQueue = await queueService.getQueue();
      setQueue(loadedQueue);
    } catch (err) {
      console.error('Failed to refresh queue:', err);
    }
  }, []);

  // Refresh Dashboard Summary
  const refreshDashboard = useCallback(async () => {
    try {
      const [loadedVoice, loadedSheetConfig, summary] = await Promise.all([
        voiceService.getBroadcastAudio(),
        sheetService.getConfig(),
        dashboardService.getDashboardSummary(),
      ]);
      setHealth({
        backendStatus: summary.backendStatus as any || 'online',
        workerStatus: summary.workerStatus as any || 'connected',
        currentTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        connectedDeviceName: 'Pixel 7 Pro',
        messagesSentToday: summary.messagesSentToday,
        failedMessages: summary.failedMessages,
      });
      setVoiceBroadcast(loadedVoice);
      setSheetConfig(loadedSheetConfig);
    } catch (err) {
      console.error('Failed to refresh dashboard metadata:', err);
    }
  }, []);

  // Initialize data
  useEffect(() => {
    const initData = async () => {
      try {
        setIsLoading(true);
        const [loadedSettings, loadedContacts, loadedPreview] = await Promise.all([
          settingsService.getSettings(),
          excelService.getContacts(),
          sheetService.getPreviewRows(),
        ]);

        setSettings(loadedSettings);
        setContacts(loadedContacts);
        setSheetPreview(loadedPreview);
        
        await Promise.all([
          refreshDashboard(),
          refreshQueue(),
        ]);
      } catch (err) {
        console.error('Failed to initialize AppContext state:', err);
      } finally {
        setIsLoading(false);
      }
    };
    initData();
  }, [refreshDashboard, refreshQueue]);

  // Update clock every second
  useEffect(() => {
    const timer = setInterval(() => {
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setHealth(prev => ({ ...prev, currentTime: timeStr }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Centralized dashboard stats polling loop (refreshes every 30 seconds globally)
  useEffect(() => {
    const timer = setInterval(() => {
      refreshDashboard();
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshDashboard]);

  const refreshHealth = useCallback(async () => {
    const res = await healthService.getHealth();
    setHealth(prev => ({
      ...prev,
      backendStatus: res.backendStatus,
      workerStatus: res.workerStatus,
      connectedDeviceName: res.connectedDeviceName,
    }));
  }, []);

  const updateSettings = useCallback(async (newSettings: SystemSettings) => {
    setIsRequestPending(true);
    try {
      await settingsService.saveSettings(newSettings);
      setSettings(newSettings);
      await refreshDashboard();
      triggerToast('Settings saved successfully.', 'success');
    } finally {
      setIsRequestPending(false);
    }
  }, [refreshDashboard]);

  const testConnection = useCallback(async (url: string) => {
    setIsRequestPending(true);
    try {
      return await settingsService.testConnection(url);
    } catch {
      return false;
    } finally {
      setIsRequestPending(false);
    }
  }, []);

  const validateSheet = useCallback(async (url: string, sheetName: string = 'Sheet1') => {
    setIsRequestPending(true);
    try {
      const isValid = await sheetService.validateUrl(url, sheetName);
      await refreshDashboard();
      if (isValid) {
        triggerToast(`Google Sheet connected to tab: ${sheetName}`, 'success');
      }
      return isValid;
    } finally {
      setIsRequestPending(false);
    }
  }, [refreshDashboard]);

  const uploadExcel = useCallback(async (file: File) => {
    setIsRequestPending(true);
    try {
      const res = await excelService.uploadExcel(file);
      setContacts(prev => [
        {
          name: 'Uploaded Panchayat Directory',
          email: 'system@gp.gov.in',
          phone: res.filename,
          variables: [`Contacts: ${res.totalContacts}`],
          status: 'Valid',
        },
        ...prev
      ]);
      await refreshDashboard();
      triggerToast(`Excel uploaded: ${res.filename} containing ${res.totalContacts} contacts`, 'success');
    } finally {
      setIsRequestPending(false);
    }
  }, [refreshDashboard]);

  const uploadAudio = useCallback(async (file: File) => {
    setIsRequestPending(true);
    try {
      const updatedAudio = await voiceService.uploadAudio(file);
      setVoiceBroadcast(updatedAudio);
      await refreshDashboard();
      triggerToast(`Voice uploaded: ${updatedAudio.filename} (${updatedAudio.fileSize})`, 'success');
    } finally {
      setIsRequestPending(false);
    }
  }, [refreshDashboard]);

  const clearQueue = useCallback(async () => {
    setIsRequestPending(true);
    try {
      await queueService.clearQueue();
      await refreshQueue();
      await refreshDashboard();
      triggerToast('WhatsApp Queue cleared successfully.', 'success');
    } finally {
      setIsRequestPending(false);
    }
  }, [refreshQueue, refreshDashboard]);

  const runQueue = useCallback(async () => {
    setIsRequestPending(true);
    try {
      await queueService.runQueue();
      await refreshQueue();
      await refreshDashboard();
      triggerToast('WhatsApp Queue campaign started successfully.', 'success');
    } finally {
      setIsRequestPending(false);
    }
  }, [refreshQueue, refreshDashboard]);

  const generateQueue = useCallback(async () => {
    setIsRequestPending(true);
    try {
      const res = await queueService.generateQueue();
      await refreshQueue();
      await refreshDashboard();
      triggerToast(`Queue generated successfully! Added ${res.addedToQueue} reminders (skipped ${res.skippedRows} duplicates)`, 'success');
      return res;
    } finally {
      setIsRequestPending(false);
    }
  }, [refreshQueue, refreshDashboard]);

  return (
    <AppContext.Provider
      value={{
        settings,
        health,
        voiceBroadcast,
        sheetConfig,
        queue,
        logs,
        contacts,
        sheetPreview,
        isLoading,
        isRequestPending,
        refreshHealth,
        updateSettings,
        testConnection,
        validateSheet,
        uploadExcel,
        uploadAudio,
        clearQueue,
        runQueue,
        generateQueue,
        refreshQueue,
        refreshDashboard,
        showToast,
      }}
    >
      {children}
      
      {/* Toast Notification Container */}
      <div className="fixed top-md right-md z-[9999] flex flex-col gap-sm max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto p-md rounded-xl shadow-lg border flex items-start gap-md transition-all duration-300 transform translate-y-0 scale-100 ${
              toast.type === 'success'
                ? 'bg-primary/10 border-primary/30 text-on-primary-container'
                : toast.type === 'error'
                ? 'bg-error-container/20 border-error-container/40 text-on-error-container'
                : 'bg-surface-container border-outline-variant/30 text-on-surface'
            }`}
            style={{
              animation: 'slide-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            }}
          >
            <span className="material-symbols-outlined shrink-0 mt-0.5" style={{
              color: toast.type === 'success' ? '#006d2f' : toast.type === 'error' ? '#ba1a1a' : 'inherit'
            }}>
              {toast.type === 'success'
                ? 'check_circle'
                : toast.type === 'error'
                ? 'error'
                : 'info'}
            </span>
            <div className="flex-1 text-sm font-medium">{toast.message}</div>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
