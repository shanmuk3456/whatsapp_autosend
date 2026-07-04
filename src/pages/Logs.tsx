import React, { useState, useEffect, useCallback } from 'react';
import { Button, StatusBadge } from '../components/UI';
import { logsService } from '../services/api';
import type { QueueItem } from '../types';

export const Logs: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [logs, setLogs] = useState<QueueItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalEntries, setTotalEntries] = useState(0);

  const fetchLogs = useCallback(async (activePage: number, query: string) => {
    try {
      const res = await logsService.getLogs(activePage, query);
      setLogs(res.data);
      setTotalEntries(res.totalEntries);
    } catch (err) {
      console.error('Failed to load logs:', err);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogs(page, searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [page, searchQuery, fetchLogs]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchLogs(page, searchQuery);
    }, 30000);
    return () => clearInterval(interval);
  }, [page, searchQuery, fetchLogs]);

  const handleExport = () => {
    setIsExporting(true);
    setTimeout(() => {
      setIsExporting(false);
      alert('Logs successfully exported as CSV!');
    }, 1000);
  };

  const filteredLogs = logs;

  return (
    <div className="max-w-7xl mx-auto space-y-lg">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
            System Logs &amp; Activity
          </h2>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Review all message statuses, errors, and system events.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <Button
            variant="outline"
            icon="filter_list"
            onClick={() => alert('Filter logs by status or source.')}
          >
            Filter
          </Button>
          <Button
            variant="primary"
            icon="download"
            isLoading={isExporting}
            onClick={handleExport}
          >
            Export Logs
          </Button>
        </div>
      </div>

      {/* Bento Layout Container */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Quick Stats Row */}
        <div className="col-span-1 md:col-span-12 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-surface-container-lowest rounded-xl p-6 border border-outline-variant/30 shadow-[0px_1px_3px_rgba(0,0,0,0.05)] flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined">send</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                Total Sent Today
              </p>
              <p className="font-headline-md text-headline-md font-bold text-on-surface mt-1">2,451</p>
            </div>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-6 border border-outline-variant/30 shadow-[0px_1px_3px_rgba(0,0,0,0.05)] flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-error/10 flex items-center justify-center text-error">
              <span className="material-symbols-outlined">error</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                Failed Messages
              </p>
              <p className="font-headline-md text-headline-md font-bold text-on-surface mt-1">12</p>
            </div>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-6 border border-outline-variant/30 shadow-[0px_1px_3px_rgba(0,0,0,0.05)] flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-tertiary/10 flex items-center justify-center text-tertiary">
              <span className="material-symbols-outlined">pending</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                Pending in Queue
              </p>
              <p className="font-headline-md text-headline-md font-bold text-on-surface mt-1">45</p>
            </div>
          </div>
        </div>

        {/* Main Data Table Area */}
        <div className="col-span-1 md:col-span-12 bg-surface-container-lowest rounded-xl border border-outline-variant/30 shadow-[0px_1px_3px_rgba(0,0,0,0.05)] overflow-hidden flex flex-col">
          {/* Table Header Controls (Search etc) */}
          <div className="p-4 border-b border-outline-variant/30 bg-surface-container-lowest flex justify-between items-center shrink-0">
            <div className="relative w-full max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">
                search
              </span>
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-outline-variant/50 focus:border-primary focus:ring-1 focus:ring-primary bg-surface font-body-md text-body-md text-on-surface outline-none transition-all animate-none"
                placeholder="Search by name, number, or error..."
                type="text"
              />
            </div>
            <div className="hidden sm:flex items-center gap-2 text-on-surface-variant font-label-md text-label-md shrink-0">
              <span className="material-symbols-outlined text-[18px]">calendar_month</span>
              <span>Last 24 Hours</span>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-grow">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-surface-container text-on-surface-variant font-label-md text-label-md uppercase tracking-wider">
                  <th className="px-6 py-4 font-medium">Recipient</th>
                  <th className="px-6 py-4 font-medium">Time (UTC)</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium">Type</th>
                  <th className="px-6 py-4 font-medium">Details / Error</th>
                  <th className="px-6 py-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20 font-body-md text-body-md bg-surface-container-lowest">
                {filteredLogs.map((log) => {
                  const initials = log.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase();
                  
                  const isSystem = log.phone === 'Internal';

                  return (
                    <tr
                      key={log.id}
                      className={`hover:bg-surface-container-low transition-colors group ${
                        isSystem ? 'bg-surface-container-highest/20' : ''
                      }`}
                    >
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          {isSystem ? (
                            <div className="w-8 h-8 rounded-full bg-surface-variant text-on-surface-variant flex items-center justify-center">
                              <span className="material-symbols-outlined text-[18px]">
                                settings_system_daydream
                              </span>
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-primary-container/20 text-on-primary-container flex items-center justify-center font-title-md text-title-md font-bold">
                              {initials}
                            </div>
                          )}
                          <div>
                            <div className="font-medium text-on-surface">{log.name}</div>
                            {!isSystem && (
                              <div className="text-on-surface-variant font-label-md text-label-md">
                                {log.phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-on-surface-variant whitespace-nowrap">
                        {log.createdAt}
                      </td>
                      <td className="px-6 py-3">
                        <StatusBadge status={log.status} />
                      </td>
                      <td className="px-6 py-3 text-on-surface-variant">{log.type}</td>
                      <td
                        className={`px-6 py-3 truncate max-w-[200px] ${
                          log.status === 'failed' ? 'text-error font-medium' : 'text-on-surface-variant'
                        }`}
                        title={log.reason || '-'}
                      >
                        {log.reason || '-'}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          onClick={() => alert(`Log Details:\nName: ${log.name}\nSource: ${log.type}\nStatus: ${log.status}\nDetails: ${log.reason || 'N/A'}`)}
                          className="text-on-surface-variant hover:text-primary transition-colors opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-surface-container cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[20px]">visibility</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredLogs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-xl text-center text-on-surface-variant">
                      No matching log items found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="p-4 border-t border-outline-variant/30 bg-surface-container-lowest flex items-center justify-between mt-auto shrink-0">
            <span className="text-on-surface-variant font-body-md text-body-md">
              Showing {totalEntries > 0 ? (page - 1) * 20 + 1 : 0} to {Math.min(page * 20, totalEntries)} of {totalEntries} entries
            </span>
            <div className="flex items-center gap-2">
              <button 
                className="p-1 rounded hover:bg-surface-container text-on-surface-variant disabled:opacity-50 cursor-pointer" 
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
              >
                <span className="material-symbols-outlined">chevron_left</span>
              </button>
              <span className="px-3 font-medium text-on-surface">Page {page} of {Math.ceil(totalEntries / 20) || 1}</span>
              <button 
                className="p-1 rounded hover:bg-surface-container text-on-surface-variant disabled:opacity-50 cursor-pointer" 
                disabled={page >= (Math.ceil(totalEntries / 20) || 1)}
                onClick={() => setPage(p => p + 1)}
              >
                <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
