import React, { useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { Button, StatusBadge } from '../components/UI';

export const Queue: React.FC = () => {
  const { queue, clearQueue, runQueue, refreshQueue } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  // Poll queue list every 30 seconds only while on Queue screen
  useEffect(() => {
    refreshQueue(); // initial mount fetch
    const timer = setInterval(() => {
      refreshQueue();
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshQueue]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshQueue();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleClear = async () => {
    setIsClearing(true);
    try {
      await clearQueue();
    } finally {
      setIsClearing(false);
    }
  };

  const handleRun = async () => {
    setIsRunning(true);
    try {
      await runQueue();
    } finally {
      setIsRunning(false);
    }
  };

  const filteredQueue = queue.filter((item) => {
    const query = searchQuery.toLowerCase();
    return (
      item.name.toLowerCase().includes(query) ||
      item.phone.toLowerCase().includes(query) ||
      item.sourceRow.toLowerCase().includes(query) ||
      item.status.toLowerCase().includes(query) ||
      (item.sheetName && item.sheetName.toLowerCase().includes(query)) ||
      (item.voiceFile && item.voiceFile.toLowerCase().includes(query))
    );
  });

  const isAnyLoading = isRefreshing || isClearing || isRunning;

  return (
    <div className="max-w-7xl mx-auto space-y-lg">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline-md text-headline-md text-on-surface">Message Queue</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Manage and monitor your pending WhatsApp reminders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            icon="refresh"
            isLoading={isRefreshing}
            disabled={isAnyLoading}
            onClick={handleRefresh}
          >
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Button
            variant="outline"
            className="border-error/50 text-error hover:bg-error-container/20"
            icon="delete_sweep"
            isLoading={isClearing}
            disabled={isAnyLoading}
            onClick={handleClear}
          >
            {isClearing ? 'Clearing...' : 'Clear Queue'}
          </Button>
          <Button
            variant="primary"
            icon="play_arrow"
            isLoading={isRunning}
            disabled={isAnyLoading}
            onClick={handleRun}
          >
            {isRunning ? 'Running...' : 'Run Queue'}
          </Button>
        </div>
      </div>

      {/* Stats Overview Bento */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest p-6 rounded-2xl shadow-[0px_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 flex flex-col gap-2 relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-surface-container rounded-full opacity-50"></div>
          <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
            Total in Queue
          </span>
          <span className="font-display-lg text-display-lg text-on-surface">
            {queue.length}
          </span>
        </div>
        <div className="bg-surface-container-lowest p-6 rounded-2xl shadow-[0px_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 flex flex-col gap-2">
          <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-secondary-container"></span> Pending
          </span>
          <span className="font-headline-lg text-headline-lg text-on-surface">
            {queue.filter((item) => item.status === 'pending').length}
          </span>
        </div>
        <div className="bg-surface-container-lowest p-6 rounded-2xl shadow-[0px_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 flex flex-col gap-2">
          <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span> Sent Today
          </span>
          <span className="font-headline-lg text-headline-lg text-primary">
            {queue.filter((item) => item.status === 'sent').length}
          </span>
        </div>
        <div className="bg-surface-container-lowest p-6 rounded-2xl shadow-[0px_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 flex flex-col gap-2">
          <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-error"></span> Failed
          </span>
          <span className="font-headline-lg text-headline-lg text-error">
            {queue.filter((item) => item.status === 'failed').length}
          </span>
        </div>
      </div>

      {/* Queue Data Table */}
      <div className="bg-surface-container-lowest rounded-2xl shadow-[0px_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 overflow-hidden flex flex-col">
        {/* Table Header Actions */}
        <div className="p-4 border-b border-outline-variant/30 flex items-center justify-between bg-surface-bright">
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">
              search
            </span>
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 py-2 bg-surface rounded-lg border border-outline-variant/50 focus:border-primary focus:ring-1 focus:ring-primary w-full md:w-64 font-body-md text-body-md text-on-surface outline-none transition-shadow"
              placeholder="Search queue..."
              type="text"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => alert('Filter queue list.')}
              className="p-2 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined">filter_list</span>
            </button>
            <button
              onClick={() => alert('Context menu.')}
              className="p-2 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined">more_vert</span>
            </button>
          </div>
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant/30 bg-surface-bright font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10 w-12">
                  <input
                    className="rounded text-primary focus:ring-primary border-outline-variant"
                    type="checkbox"
                  />
                </th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Recipient Name</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Phone Number</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Voice File</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Source Row</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Sheet Name</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Status</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Created Time</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10">Updated Time</th>
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="font-body-md text-body-md text-on-surface divide-y divide-outline-variant/20">
              {filteredQueue.map((item) => (
                <tr
                  key={item.id}
                  className={`hover:bg-surface-container-lowest/50 transition-colors group ${
                    item.status === 'failed' ? 'bg-error-container/10' : ''
                  }`}
                >
                  <td className="p-4">
                    <input
                      className="rounded text-primary focus:ring-primary border-outline-variant"
                      type="checkbox"
                    />
                  </td>
                  <td className="p-4 font-medium">{item.name}</td>
                  <td className="p-4 font-mono text-sm text-on-surface-variant">{item.phone}</td>
                  <td className="p-4 text-on-surface-variant truncate max-w-[120px]" title={item.voiceFile}>{item.voiceFile}</td>
                  <td className="p-4 font-semibold text-on-surface-variant">{item.sourceRow}</td>
                  <td className="p-4 text-on-surface-variant">{item.sheetName || 'Sheet1'}</td>
                  <td className="p-4">
                    <StatusBadge status={item.status} />
                    {item.status === 'failed' && item.reason && (
                      <div className="text-[11px] text-error mt-0.5">{item.reason}</div>
                    )}
                  </td>
                  <td className="p-4 text-on-surface-variant">{item.createdAt}</td>
                  <td className="p-4 text-on-surface-variant">{item.updatedAt}</td>
                  <td className="p-4 text-right">
                    <div className="flex justify-end gap-1">
                      {item.status === 'failed' ? (
                        <button
                          onClick={() => alert(`Retrying queue item: ${item.name}`)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-primary transition-all cursor-pointer"
                          title="Retry"
                        >
                          <span className="material-symbols-outlined text-[20px]">replay</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => alert(`Editing queue item: ${item.name}`)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-primary transition-all cursor-pointer"
                          title="Edit"
                        >
                          <span className="material-symbols-outlined text-[20px]">edit</span>
                        </button>
                      )}
                      <button
                        onClick={() => alert(`Removing queue item: ${item.name}`)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-error transition-all cursor-pointer"
                        title="Remove"
                      >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredQueue.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-xl text-center text-on-surface-variant">
                    No items in queue. Use 'Generate Queue' or sync a Google Sheet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4 border-t border-outline-variant/30 flex items-center justify-between bg-surface-bright">
          <span className="font-body-md text-body-md text-on-surface-variant">
            Showing 1 to {filteredQueue.length} of {queue.length} entries
          </span>
          <div className="flex items-center gap-1">
            <button className="p-1 rounded text-on-surface-variant hover:bg-surface-container disabled:opacity-50" disabled>
              <span className="material-symbols-outlined">chevron_left</span>
            </button>
            <button className="w-8 h-8 rounded bg-primary text-on-primary font-label-md text-label-md flex items-center justify-center">
              1
            </button>
            <button className="w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container font-label-md text-label-md flex items-center justify-center transition-colors">
              2
            </button>
            <button className="w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container font-label-md text-label-md flex items-center justify-center transition-colors">
              3
            </button>
            <span className="text-on-surface-variant px-1">...</span>
            <button className="p-1 rounded text-on-surface-variant hover:bg-surface-container transition-colors">
              <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
