import React, { useState, useRef } from 'react';
import { useApp } from '../contexts/AppContext';
import { Card, Button, StatusBadge } from '../components/UI';
import { progressService, triggerToast } from '../services/api';

export const ExcelContacts: React.FC = () => {
  const { contacts, uploadExcel, isRequestPending, activeExcel, refreshActiveExcel, refreshContacts, refreshQueue } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isCheckingProgress, setIsCheckingProgress] = useState(false);
  const [progressResult, setProgressResult] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const progressInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    refreshActiveExcel();
    refreshContacts();
  }, [refreshActiveExcel, refreshContacts]);

  const filteredContacts = contacts ? contacts.filter((c) => {
    const query = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(query) ||
      c.phone.toLowerCase().includes(query) ||
      (c.email && c.email.toLowerCase().includes(query))
    );
  }) : [];

  const handleUploadExcel = () => {
    fileInputRef.current?.click();
  };

  const handleCheckProgressClick = () => {
    progressInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      setIsUploading(true);
      try {
        await uploadExcel(file);
      } finally {
        setIsUploading(false);
      }
    }
  };

  const handleProgressFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      setIsCheckingProgress(true);
      try {
        const res = await progressService.checkProgressExcel(file, true);
        setProgressResult(res);
        await refreshQueue();
        triggerToast(
          `Checked ${file.name}: ${res.counts?.attention_required ?? 0} require attention (${res.queued_count ?? 0} queued for mobile app).`,
          'success'
        );
      } finally {
        setIsCheckingProgress(false);
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">Excel Contacts</h2>
          <p className="text-on-surface-variant mt-1">
            Manage and sync your contact lists for broadcast campaigns.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept=".xlsx,.xls"
            onChange={handleFileChange}
          />
          <input
            type="file"
            ref={progressInputRef}
            className="hidden"
            accept=".xlsx,.xls"
            onChange={handleProgressFileChange}
          />
          <Button
            variant="outline"
            icon="fact_check"
            isLoading={isCheckingProgress}
            disabled={isRequestPending || isCheckingProgress}
            onClick={handleCheckProgressClick}
          >
            {isCheckingProgress ? 'Checking...' : 'Check Progress Excel'}
          </Button>
          <Button
            variant="primary"
            icon="upload_file"
            isLoading={isUploading}
            disabled={isRequestPending || isCheckingProgress}
            onClick={handleUploadExcel}
          >
            {isUploading ? 'Uploading...' : 'Upload Directory'}
          </Button>
        </div>
      </div>

      {/* Bento Grid Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Metadata Card (Left Column) */}
        <div className="md:col-span-4 lg:col-span-3 space-y-6">
          {/* Current File Status */}
          <div className="bg-surface-container-lowest rounded-xl p-6 shadow-[0px_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-primary-container/20 rounded-bl-full -z-10"></div>
            <h3 className="font-title-md text-title-md text-on-surface mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">description</span>
              Active File
            </h3>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">File Name</p>
                <p className="font-medium text-on-surface truncate" title={activeExcel?.filename || 'No Active File'}>
                  {activeExcel?.filename || 'No Active File'}
                </p>
              </div>
              <div>
                <p className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">Last Synced</p>
                <p className="text-on-surface font-medium">
                  {activeExcel ? new Date(activeExcel.uploaded_at).toLocaleString() : 'Never'}
                </p>
              </div>
              <div className="pt-4 border-t border-outline-variant/30 flex justify-between items-end">
                <div>
                  <p className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
                    Total Contacts
                  </p>
                  <p className="font-display-lg text-display-lg text-primary leading-none">
                    {activeExcel?.total_contacts || 0}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Data Health / Insights */}
          <Card title="Data Health">
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-on-surface-variant flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary block"></span> Valid Numbers
                </span>
                <span className="font-medium">{activeExcel?.valid_contacts || 0}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-on-surface-variant flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-error block"></span> Invalid Format
                </span>
                <span className="font-medium text-error">{activeExcel?.invalid_contacts || 0}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-on-surface-variant flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-secondary-container block"></span> Duplicates
                </span>
                <span className="font-medium text-on-surface-variant">{activeExcel?.duplicates || 0}</span>
              </div>
            </div>
          </Card>
        </div>

        {/* Contacts Table Area (Right Column) */}
        <div className="md:col-span-8 lg:col-span-9 bg-surface-container-lowest rounded-xl shadow-[0px_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 flex flex-col overflow-hidden h-[600px]">
          {/* Table Header / Toolbar */}
          <div className="p-4 md:p-6 border-b border-outline-variant/30 flex flex-col md:flex-row justify-between items-center gap-4 bg-surface-bright shrink-0">
            <div className="relative w-full md:w-96">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">
                search
              </span>
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-surface-container rounded-lg border-none focus:ring-2 focus:ring-primary text-sm placeholder-on-surface-variant/70 text-on-surface outline-none transition-shadow"
                placeholder="Search contacts by name, number, or tag..."
                type="text"
              />
            </div>
          </div>

          {/* Data Table */}
          <div className="flex-grow overflow-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead className="sticky top-0 bg-surface-container-lowest z-10 shadow-sm border-b border-outline-variant/30">
                <tr>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Name
                  </th>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Phone Number
                  </th>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Variables
                  </th>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {filteredContacts.map((contact, index) => (
                  <tr key={index} className="hover:bg-surface-container/30 transition-colors group">
                    <td className="py-3 px-6">
                      <div className="font-medium text-on-surface">{contact.name}</div>
                      {contact.email && (
                        <div className="text-xs text-on-surface-variant">{contact.email}</div>
                      )}
                    </td>
                    <td className="py-3 px-6 font-mono text-sm">{contact.phone}</td>
                    <td className="py-3 px-6">
                      <div className="flex gap-1 flex-wrap">
                        {contact.variables.length > 0 ? (
                          contact.variables.map((v: string, i: number) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded text-[10px] font-medium bg-surface-container-high text-on-surface"
                            >
                              {v}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-on-surface-variant italic">None</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-6">
                      <StatusBadge status={contact.status} />
                    </td>
                  </tr>
                ))}
                {filteredContacts.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-xl text-center text-on-surface-variant">
                      No contacts matching search query.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="p-4 border-t border-outline-variant/30 flex justify-between items-center bg-surface-bright text-sm text-on-surface-variant shrink-0">
            <span>Showing 1 to {filteredContacts.length} of {contacts.length} entries</span>
            <div className="flex gap-1">
              <button
                className="p-1 rounded hover:bg-surface-container disabled:opacity-50"
                disabled
              >
                <span className="material-symbols-outlined text-[20px]">chevron_left</span>
              </button>
              <button className="px-3 py-1 rounded bg-primary text-on-primary font-medium">1</button>
              <button className="px-3 py-1 rounded hover:bg-surface-container">2</button>
              <button className="px-3 py-1 rounded hover:bg-surface-container">3</button>
              <span className="px-2 py-1">...</span>
              <button className="p-1 rounded hover:bg-surface-container">
                <span className="material-symbols-outlined text-[20px]">chevron_right</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {progressResult && (
        <Card title={`Progress Check Results (${progressResult.counts?.attention_required ?? 0} Requiring Attention)`} icon="fact_check">
          <div className="flex flex-wrap gap-4 mb-4 text-sm">
            <span>Directory: <strong>{progressResult.counts?.total_directory ?? 0}</strong></span>
            <span className="text-error">Missing: <strong>{progressResult.counts?.missing ?? 0}</strong></span>
            <span className="text-warning">Incomplete: <strong>{progressResult.counts?.incomplete ?? 0}</strong></span>
            <span className="text-primary">Completed: <strong>{progressResult.counts?.completed ?? 0}</strong></span>
          </div>
          <div className="overflow-x-auto border border-outline-variant/30 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/30 text-xs uppercase text-on-surface-variant">
                  <th className="py-2 px-4">Panchayat Secretary Name</th>
                  <th className="py-2 px-4">Panchayat Name</th>
                  <th className="py-2 px-4">Mobile Number</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4">Missing / Incomplete Fields</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20 text-sm">
                {(progressResult.attention_required || []).map((row: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2 px-4">{row.panchayat_secretary_name || '-'}</td>
                    <td className="py-2 px-4 font-medium">{row.panchayat_name}</td>
                    <td className="py-2 px-4 font-mono">{row.mobile_number}</td>
                    <td className="py-2 px-4"><StatusBadge status={row.completion_status} /></td>
                    <td className="py-2 px-4 text-on-surface-variant">{(row.missing_fields || []).join(', ')}</td>
                  </tr>
                ))}
                {(progressResult.attention_required || []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-on-surface-variant">
                      All Panchayats in the directory are completed.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
