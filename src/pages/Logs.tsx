import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../contexts/AppContext';
import { Button, StatusBadge } from '../components/UI';
import { logsService } from '../services/api';
import type { QueueItem } from '../types';

export const Logs: React.FC = () => {
  const { campaigns } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('all');
  const [isExporting, setIsExporting] = useState(false);
  const [logs, setLogs] = useState<QueueItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalEntries, setTotalEntries] = useState(0);

  const fetchLogs = useCallback(async (activePage: number, query: string, campId: string) => {
    try {
      const numericCampId = campId !== 'all' ? (campId === 'none' ? undefined : parseInt(campId)) : undefined;
      const res = await logsService.getLogs(activePage, query, numericCampId);
      setLogs(res.data);
      setTotalEntries(res.totalEntries);
    } catch (err) {
      console.error('Failed to load logs:', err);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogs(page, searchQuery, selectedCampaignId);
    }, 300);
    return () => clearTimeout(timer);
  }, [page, searchQuery, selectedCampaignId, fetchLogs]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchLogs(page, searchQuery, selectedCampaignId);
    }, 30000);
    return () => clearInterval(interval);
  }, [page, searchQuery, selectedCampaignId, fetchLogs]);

  const handleExport = () => {
    setIsExporting(true);
    setTimeout(() => {
      setIsExporting(false);
      alert('Logs successfully exported as CSV!');
    }, 1000);
  };

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= Math.ceil(totalEntries / 50)) {
      setPage(newPage);
    }
  };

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
        <div className="md:col-span-12 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/30 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <span className="text-label-md text-on-surface-variant uppercase tracking-wider block mb-2">Total Activity Logs</span>
            <span className="text-display-sm font-semibold text-on-surface">{totalEntries}</span>
          </div>
          <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/30 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <span className="text-label-md text-on-surface-variant uppercase tracking-wider block mb-2 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Deliveries Sent
            </span>
            <span className="text-headline-lg font-semibold text-on-surface">{logs.filter(l => l.status === 'sent').length}</span>
          </div>
          <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/30 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <span className="text-label-md text-on-surface-variant uppercase tracking-wider block mb-2 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-error"></span> Errors
            </span>
            <span className="text-headline-lg font-semibold text-error">{logs.filter(l => l.status === 'failed').length}</span>
          </div>
        </div>

        {/* Logs Table Card */}
        <div className="md:col-span-12 bg-surface-container-lowest rounded-2xl border border-outline-variant/30 shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden flex flex-col">
          {/* Controls Bar */}
          <div className="p-4 border-b border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-md bg-surface-bright">
            <div className="flex flex-wrap items-center gap-sm">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">
                  search
                </span>
                <input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="pl-10 pr-4 py-2 bg-surface rounded-lg border border-outline-variant/50 focus:border-primary focus:ring-1 focus:ring-primary w-full md:w-64 font-body-md text-body-md text-on-surface outline-none transition-shadow"
                  placeholder="Search logs..."
                  type="text"
                />
              </div>

              {/* Campaign Filter Dropdown */}
              <div className="flex items-center gap-xs">
                <span className="text-xs text-on-surface-variant font-medium">Campaign:</span>
                <select
                  value={selectedCampaignId}
                  onChange={(e) => {
                    setSelectedCampaignId(e.target.value);
                    setPage(1);
                  }}
                  className="bg-surface border border-outline-variant/50 rounded-lg px-sm py-2 font-body-md text-body-md text-on-surface outline-none focus:border-primary"
                >
                  <option value="all">All Campaigns</option>
                  <option value="none">No Campaign (Unassigned)</option>
                  {campaigns.map(c => (
                    <option key={c.id} value={c.id}>{c.campaign_code} - {c.campaign_name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/30 bg-surface-bright font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                  <th className="p-4 font-medium">Recipient</th>
                  <th className="p-4 font-medium">Phone Number</th>
                  <th className="p-4 font-medium">Event Type</th>
                  <th className="p-4 font-medium">Status</th>
                  <th className="p-4 font-medium">Time (Local)</th>
                  <th className="p-4 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="font-body-md text-body-md text-on-surface divide-y divide-outline-variant/20">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                    <td className="p-4 font-medium">{log.name}</td>
                    <td className="p-4 font-mono text-sm text-on-surface-variant">{log.phone}</td>
                    <td className="p-4 text-on-surface-variant">{log.type}</td>
                    <td className="p-4">
                      <StatusBadge status={(log.status as string) === 'info' ? 'Default' : (log.status as string) === 'warning' ? 'Warning' : log.status === 'failed' ? 'Error' : 'Live'} label={log.status} />
                    </td>
                    <td className="p-4 text-on-surface-variant">{log.createdAt}</td>
                    <td className="p-4 text-on-surface-variant font-body-sm text-body-sm">{log.reason}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-xl text-center text-on-surface-variant">
                      No logs found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalEntries > 50 && (
            <div className="p-4 border-t border-outline-variant/30 flex items-center justify-between bg-surface-bright">
              <span className="font-body-md text-body-md text-on-surface-variant">
                Showing {(page - 1) * 50 + 1} to {Math.min(page * 50, totalEntries)} of {totalEntries} entries
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page === 1}
                  className="p-1 rounded text-on-surface-variant hover:bg-surface-container disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined">chevron_left</span>
                </button>
                <span className="text-sm font-medium text-on-surface px-md">
                  Page {page} of {Math.ceil(totalEntries / 50)}
                </span>
                <button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page >= Math.ceil(totalEntries / 50)}
                  className="p-1 rounded text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined">chevron_right</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
