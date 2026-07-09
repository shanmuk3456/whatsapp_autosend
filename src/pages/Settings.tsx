import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useApp } from '../contexts/AppContext';
import { Card, Button, StatusBadge } from '../components/UI';

const settingsSchema = z.object({
  backendUrl: z.string().url('Please enter a valid backend endpoint URL (starting with http:// or https://)'),
  pollingInterval: z.number()
    .min(5, 'Polling interval must be at least 5 seconds')
    .max(300, 'Polling interval cannot exceed 300 seconds'),
  googleSheetUrl: z.string().optional().or(z.literal('')),
  reminderIntervalHours: z.number()
    .min(1, 'Reminder interval must be at least 1 hour')
    .max(168, 'Reminder interval cannot exceed 1 week'),
  maxReminderCount: z.number()
    .min(1, 'Max reminder count must be at least 1')
    .max(20, 'Max reminder count cannot exceed 20'),
  enableAutomaticRepeat: z.boolean(),
  stopAfterPayment: z.boolean(),
  autoDisableCompletedCampaign: z.boolean(),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

export const Settings: React.FC = () => {
  const { settings, updateSettings, testConnection, health, showToast, isRequestPending } = useApp();
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<'connected' | 'disconnected' | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
    reset,
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      backendUrl: settings.backendUrl,
      pollingInterval: settings.pollingInterval,
      googleSheetUrl: settings.googleSheetUrl || '',
      reminderIntervalHours: settings.reminderIntervalHours ?? 6,
      maxReminderCount: settings.maxReminderCount ?? 4,
      enableAutomaticRepeat: settings.enableAutomaticRepeat ?? true,
      stopAfterPayment: settings.stopAfterPayment ?? true,
      autoDisableCompletedCampaign: settings.autoDisableCompletedCampaign ?? true,
    },
  });

  const watchedBackendUrl = watch('backendUrl');

  const onSave = async (data: SettingsFormValues) => {
    setIsSaving(true);
    try {
      await updateSettings({
        backendUrl: data.backendUrl,
        pollingInterval: data.pollingInterval,
        googleSheetUrl: data.googleSheetUrl || '',
        appVersion: settings.appVersion,
        reminderIntervalHours: data.reminderIntervalHours,
        maxReminderCount: data.maxReminderCount,
        enableAutomaticRepeat: data.enableAutomaticRepeat,
        stopAfterPayment: data.stopAfterPayment,
        autoDisableCompletedCampaign: data.autoDisableCompletedCampaign,
      });
      reset(data); // reset dirty state
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!watchedBackendUrl) {
      showToast('Please enter a backend URL to test.', 'warning');
      return;
    }
    
    setIsTesting(true);
    setTestResult(null);
    try {
      const isValid = await testConnection(watchedBackendUrl);
      if (isValid) {
        setTestResult('connected');
        showToast('Connection test successful!', 'success');
      } else {
        setTestResult('disconnected');
        showToast('Connection test failed. Backend is unreachable.', 'error');
      }
    } catch {
      setTestResult('disconnected');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-xl">
        <h2 className="font-headline-md text-headline-md text-on-surface mb-xs">System Settings</h2>
        <p className="font-body-md text-body-md text-on-surface-variant">
          Configure core technical parameters and application behavior.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-lg">
        {/* Form Section */}
        <form onSubmit={handleSubmit(onSave)} className="md:col-span-8 space-y-lg">
          {/* API Config Card */}
          <Card title="Backend Configuration" icon="api">
            <div className="space-y-md">
              {/* Backend URL Input */}
              <div>
                <label className="block font-label-lg text-label-lg text-on-surface-variant mb-xs">
                  Backend URL (Endpoint)
                </label>
                <div className="flex gap-sm items-start">
                  <div className="flex-1">
                    <input
                      {...register('backendUrl')}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-md py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                      type="url"
                    />
                    {errors.backendUrl && (
                      <p className="text-error text-xs mt-1 font-label-md">{errors.backendUrl.message}</p>
                    )}
                  </div>
                  
                  {/* Test Connection Button */}
                  <Button
                    type="button"
                    variant="outline"
                    isLoading={isTesting}
                    disabled={isRequestPending}
                    onClick={handleTestConnection}
                    className="shrink-0"
                  >
                    {isTesting ? 'Testing...' : 'Test Connection'}
                  </Button>
                </div>
                <p className="font-label-md text-label-md text-on-surface-variant mt-1">
                  The primary REST endpoint for message queuing and status synchronization.
                </p>
              </div>

              {/* Test Result Indicator */}
              {testResult && (
                <div className="flex items-center gap-sm bg-surface-container p-sm rounded-lg border border-outline-variant/30">
                  <span className="font-label-md text-label-md text-on-surface-variant">Connection Status:</span>
                  <StatusBadge
                    status={testResult === 'connected' ? 'Connected' : 'Disconnected'}
                    label={testResult === 'connected' ? 'Connected' : 'Disconnected'}
                  />
                </div>
              )}

              {/* Polling Interval */}
              <div>
                <label className="block font-label-lg text-label-lg text-on-surface-variant mb-xs">
                  Polling Interval (Seconds)
                </label>
                <div className="relative">
                  <input
                    {...register('pollingInterval', { valueAsNumber: true })}
                    className="w-full bg-surface border border-outline-variant rounded-lg pl-md pr-xl py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    type="number"
                  />
                  <span className="absolute right-md top-1/2 -translate-y-1/2 text-on-surface-variant font-body-md">
                    sec
                  </span>
                </div>
                {errors.pollingInterval && (
                  <p className="text-error text-xs mt-1 font-label-md">{errors.pollingInterval.message}</p>
                )}
                <p className="font-label-md text-label-md text-on-surface-variant mt-1">
                  Frequency at which the app checks for new messages to dispatch.
                </p>
              </div>

              {/* Google Sheet URL (Display) */}
              <div>
                <label className="block font-label-lg text-label-lg text-on-surface-variant mb-xs">
                  Current Google Sheet URL
                </label>
                <input
                  {...register('googleSheetUrl')}
                  className="w-full bg-surface-container-low border border-outline-variant/50 rounded-lg px-md py-sm font-body-md text-body-md text-on-surface-variant cursor-not-allowed"
                  type="url"
                  disabled
                />
                <p className="font-label-md text-label-md text-on-surface-variant mt-1">
                  Primary spreadsheet feed. Update this resource on the Google Sheet page.
                </p>
              </div>
            </div>
          </Card>

          {/* Campaign Settings Card */}
          <Card title="Campaign Automation Settings" icon="autorenew">
            <div className="space-y-md">
              {/* Reminder Interval */}
              <div>
                <label className="block font-label-lg text-label-lg text-on-surface-variant mb-xs">
                  Reminder Interval (Hours)
                </label>
                <div className="relative">
                  <input
                    {...register('reminderIntervalHours', { valueAsNumber: true })}
                    className="w-full bg-surface border border-outline-variant rounded-lg pl-md pr-xl py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    type="number"
                  />
                  <span className="absolute right-md top-1/2 -translate-y-1/2 text-on-surface-variant font-body-md">
                    hrs
                  </span>
                </div>
                {errors.reminderIntervalHours && (
                  <p className="text-error text-xs mt-1 font-label-md">{errors.reminderIntervalHours.message}</p>
                )}
                <p className="font-label-md text-label-md text-on-surface-variant mt-1">
                  How often to repeat reminder tasks if payment is still pending.
                </p>
              </div>

              {/* Maximum Reminder Count */}
              <div>
                <label className="block font-label-lg text-label-lg text-on-surface-variant mb-xs">
                  Maximum Reminder Count
                </label>
                <input
                  {...register('maxReminderCount', { valueAsNumber: true })}
                  className="w-full bg-surface border border-outline-variant rounded-lg px-md py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  type="number"
                />
                {errors.maxReminderCount && (
                  <p className="text-error text-xs mt-1 font-label-md">{errors.maxReminderCount.message}</p>
                )}
                <p className="font-label-md text-label-md text-on-surface-variant mt-1">
                  Maximum number of reminder attempts per Panchayat campaign.
                </p>
              </div>

              {/* Toggle: Enable Automatic Repeat */}
              <div className="flex items-center justify-between p-sm hover:bg-surface-container-high/35 rounded-lg transition-all">
                <div>
                  <span className="block font-label-lg text-label-lg text-on-surface font-semibold">Enable Automatic Repeat</span>
                  <span className="block font-label-md text-label-md text-on-surface-variant">Continuously check sheet and repeat reminders</span>
                </div>
                <input
                  {...register('enableAutomaticRepeat')}
                  type="checkbox"
                  className="w-5 h-5 rounded accent-primary cursor-pointer border-outline-variant focus:ring-primary"
                />
              </div>

              {/* Toggle: Stop After Payment */}
              <div className="flex items-center justify-between p-sm hover:bg-surface-container-high/35 rounded-lg transition-all">
                <div>
                  <span className="block font-label-lg text-label-lg text-on-surface font-semibold">Stop After Payment</span>
                  <span className="block font-label-md text-label-md text-on-surface-variant">Cancel future reminders once balance becomes zero</span>
                </div>
                <input
                  {...register('stopAfterPayment')}
                  type="checkbox"
                  className="w-5 h-5 rounded accent-primary cursor-pointer border-outline-variant focus:ring-primary"
                />
              </div>

              {/* Toggle: Auto Disable Campaign */}
              <div className="flex items-center justify-between p-sm hover:bg-surface-container-high/35 rounded-lg transition-all">
                <div>
                  <span className="block font-label-lg text-label-lg text-on-surface font-semibold">Auto Disable Completed Campaign</span>
                  <span className="block font-label-md text-label-md text-on-surface-variant">Automatically disable campaign when all Panchayats pay or reach max reminders</span>
                </div>
                <input
                  {...register('autoDisableCompletedCampaign')}
                  type="checkbox"
                  className="w-5 h-5 rounded accent-primary cursor-pointer border-outline-variant focus:ring-primary"
                />
              </div>
            </div>
          </Card>

          {/* Form Actions */}
          <div className="flex justify-end gap-md pt-sm">
            <Button
              type="button"
              variant="outline"
              disabled={!isDirty || isRequestPending}
              onClick={() => {
                reset();
                setTestResult(null);
              }}
            >
              Discard Changes
            </Button>
            <Button type="submit" variant="primary" icon="save" isLoading={isSaving} disabled={!isDirty || isRequestPending}>
              {isSaving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>

        {/* Sidebar Info Section */}
        <div className="md:col-span-4 space-y-lg">
          {/* App Info Bento */}
          <div className="bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/30 p-lg flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-surface-container-high rounded-full flex items-center justify-center mb-md border border-outline-variant">
              <span className="material-symbols-outlined text-primary text-[32px]">verified</span>
            </div>
            <h4 className="font-title-md text-title-md text-on-surface">Application Version</h4>
            <p className="font-body-md text-body-md text-on-surface-variant mb-md">
              {settings.appVersion}
            </p>
            <div className="w-full space-y-sm text-left border-t border-outline-variant/30 pt-md">
              <div className="flex justify-between items-center">
                <span className="font-label-md text-label-md text-on-surface-variant">Last Update</span>
                <span className="font-body-md text-body-md text-on-surface">Oct 24, 2023</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-label-md text-label-md text-on-surface-variant">Environment</span>
                <span className="font-body-md text-body-md text-on-surface">Production</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-label-md text-label-md text-on-surface-variant">License</span>
                <span className="font-body-md text-body-md text-primary font-medium">Active</span>
              </div>
            </div>
          </div>

          {/* System Status Subtle Card */}
          <div className="bg-surface-container-low rounded-xl border border-outline-variant/20 p-md">
            <div className="flex items-center gap-sm mb-xs">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
              <span className="font-label-lg text-label-lg text-on-surface">System Healthy</span>
            </div>
            <p className="font-body-md text-body-md text-on-surface-variant text-sm">
              The physical Android worker device ({health.connectedDeviceName}) is connected and polling is active.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
