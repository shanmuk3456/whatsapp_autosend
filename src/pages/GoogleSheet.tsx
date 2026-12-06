import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useApp } from '../contexts/AppContext';
import { Card, Button, StatusBadge } from '../components/UI';

const sheetSchema = z.object({
  url: z.string().url('Please enter a valid Google Sheet URL (starting with http:// or https://)'),
});

type SheetFormValues = z.infer<typeof sheetSchema>;

export const GoogleSheet: React.FC = () => {
  const { sheetConfig, sheetPreview, validateSheet, updateSettings, settings, isRequestPending, refreshDashboard } = useApp();
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<'success' | 'error' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SheetFormValues>({
    resolver: zodResolver(sheetSchema),
    defaultValues: {
      url: settings.googleSheetUrl,
    },
  });

  const onSubmit = async (data: SheetFormValues) => {
    setIsValidating(true);
    setValidationResult(null);
    setErrorMessage(null);
    try {
      const isValid = await validateSheet(data.url);
      if (isValid) {
        // Also persist URL to settings
        await updateSettings({
          ...settings,
          googleSheetUrl: data.url,
        });
        setValidationResult('success');
      } else {
        setValidationResult('error');
        setErrorMessage('Failed to connect Google Sheet URL.');
      }
    } catch (err: any) {
      setValidationResult('error');
      const errDetail = err.response?.data?.detail || err.message || 'Cannot reach or parse spreadsheet.';
      setErrorMessage(typeof errDetail === 'string' ? errDetail : JSON.stringify(errDetail));
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-lg">
      {/* Header */}
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface mb-xs">Google Sheet Configuration</h2>
        <p className="font-body-md text-body-md text-on-surface-variant">
          Connect and manage your primary data source for WhatsApp reminders.
        </p>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg">
        {/* Left Column: Config & Status */}
        <div className="lg:col-span-4 space-y-lg">
          {/* Configuration Card */}
          <Card title="Data Source URL" icon="link">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-md">
              <div>
                <label className="block font-label-md text-label-md text-on-surface-variant mb-xs">
                  Google Sheet Link
                </label>
                <input
                  {...register('url')}
                  className="w-full px-md py-sm rounded-lg border border-outline-variant bg-surface text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary font-body-md text-body-md shadow-sm"
                  placeholder="Paste full URL here..."
                  type="text"
                />
                {errors.url && (
                  <p className="text-error text-xs mt-1 font-label-md">{errors.url.message}</p>
                )}
              </div>

              {validationResult === 'success' && (
                <div className="bg-primary/10 border border-primary/30 p-sm rounded-lg text-primary text-xs flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  <span>Sheet URL successfully validated & connected!</span>
                </div>
              )}

              {validationResult === 'error' && (
                <div className="bg-error/10 border border-error/30 p-sm rounded-lg text-error text-xs flex items-start gap-sm">
                  <span className="material-symbols-outlined text-[16px] mt-0.5 shrink-0">error</span>
                  <span>{errorMessage || 'Failed to validate Google Sheet URL format.'}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-xs">
                <span className="font-label-md text-label-md text-outline">Auto-sync every 5m</span>
                <Button variant="primary" type="submit" icon="sync" isLoading={isValidating} disabled={isRequestPending}>
                  {isValidating ? 'Connecting...' : 'Validate'}
                </Button>
              </div>
            </form>
          </Card>

          {/* Status Card */}
          <Card title="Connection Status">
            <div className="space-y-md">
              <div className="flex items-start gap-md">
                <div className="w-8 h-8 rounded-full bg-primary-container/20 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-primary" style={{ fontSize: '20px' }}>
                    check_circle
                  </span>
                </div>
                <div>
                  <p className="font-label-lg text-label-lg text-on-surface">
                    {sheetConfig.status === 'connected' ? 'Active & Connected' : 'Disconnected'}
                  </p>
                  <p className="font-body-md text-body-md text-on-surface-variant text-sm">
                    {sheetConfig.status === 'connected'
                      ? 'Sheet access verified successfully.'
                      : 'Please input a valid URL and connect.'}
                  </p>
                </div>
              </div>
              <div className="h-px w-full bg-outline-variant/30"></div>
              <div className="grid grid-cols-2 gap-sm">
                <div>
                  <p className="font-label-md text-label-md text-outline">Last Checked</p>
                  <p className="font-body-md text-body-md text-on-surface font-medium">
                    {sheetConfig.lastChecked}
                  </p>
                </div>
                <div>
                  <p className="font-label-md text-label-md text-outline">Total Rows</p>
                  <p className="font-body-md text-body-md text-on-surface font-medium">
                    {sheetConfig.status === 'connected' ? sheetConfig.totalRows.toLocaleString() : '-'}
                  </p>
                </div>
                <div>
                  <p className="font-label-md text-label-md text-outline">Columns Mapped</p>
                  <p className="font-body-md text-body-md text-on-surface font-medium">
                    {sheetConfig.status === 'connected' ? `${sheetConfig.columnsMapped} / 5` : '-'}
                  </p>
                </div>
                <div>
                  <p className="font-label-md text-label-md text-outline">Pending Reminders</p>
                  <p className="font-body-md text-body-md text-on-surface font-medium">
                    {sheetConfig.status === 'connected' ? sheetConfig.pendingReminders : '-'}
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Data Preview */}
        <div className="lg:col-span-8">
          <Card
            title="Data Preview"
            icon="visibility"
            iconColorClass="text-secondary"
            rightHeaderAction={
              <button
                className="text-primary hover:bg-primary-container/10 p-sm rounded-full transition-colors flex items-center justify-center cursor-pointer"
                title="Refresh Preview"
                onClick={() => refreshDashboard()}
              >
                <span className="material-symbols-outlined">refresh</span>
              </button>
            }
          >
            <p className="font-body-md text-body-md text-on-surface-variant mb-md">
              Showing the 5 most recent rows from '{sheetConfig.sheetName || 'Sheet1'}'.
            </p>
            <div className="overflow-x-auto border border-outline-variant/30 rounded-lg">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant/30">
                    <th className="py-sm px-md font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                      Panchayat / Location
                    </th>
                    <th className="py-sm px-md font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                      Detected Column
                    </th>
                    <th className="py-sm px-md font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                      Row
                    </th>
                    <th className="py-sm px-md font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                      Missing / Incomplete Fields
                    </th>
                    <th className="py-sm px-md font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="font-body-md text-body-md text-on-surface divide-y divide-outline-variant/30">
                  {sheetConfig.status === 'connected' && sheetPreview.length > 0 ? (
                    sheetPreview.map((row, idx) => (
                      <tr key={idx} className="hover:bg-surface-container-lowest/50 transition-colors">
                        <td className="py-md px-md font-medium">{row.name}</td>
                        <td className="py-md px-md text-secondary">{row.column}</td>
                        <td className="py-md px-md font-mono text-sm">{row.sourceRow}</td>
                        <td
                          className="py-md px-md truncate max-w-[220px]"
                          title={row.missingFields}
                        >
                          {row.missingFields}
                        </td>
                        <td className="py-md px-md">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-xl text-center text-on-surface-variant">
                        No active sheet connection. Configure and validate the URL to display rows.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
