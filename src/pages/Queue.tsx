import React, { useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { Button, StatusBadge } from '../components/UI';

export const Queue: React.FC = () => {
  const { queue, clearQueue, runQueue, refreshQueue, campaigns } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('all');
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

  // Filter based on Search and Selected Campaign
  const filteredQueue = queue.filter((item) => {
    // 1. Search Query filter
    const query = searchQuery.toLowerCase();
    const matchesSearch = (
      item.name.toLowerCase().includes(query) ||
      item.phone.toLowerCase().includes(query) ||
      item.sourceRow.toLowerCase().includes(query) ||
      item.status.toLowerCase().includes(query) ||
      (item.sheetName && item.sheetName.toLowerCase().includes(query)) ||
      (item.voiceFile && item.voiceFile.toLowerCase().includes(query))
    );

    // 2. Campaign filter
    if (selectedCampaignId === 'all') {
      return matchesSearch;
    }
    if (selectedCampaignId === 'none') {
      return matchesSearch && !item.campaign_id;
    }
    return matchesSearch && item.campaign_id === parseInt(selectedCampaignId);
  });

  // Map campaigns by ID for fast lookup
  const campaignsMap = React.useMemo(() => {
    const map = new Map<number, typeof campaigns[0]>();
    campaigns.forEach(c => map.set(c.id, c));
    return map;
  }, [campaigns]);

  // Group queue items by campaign
  const groupedQueue = React.useMemo(() => {
    const groups: { [key: string]: { name: string; items: typeof filteredQueue } } = {};
    
    filteredQueue.forEach(item => {
      const cId = item.campaign_id || 0;
      const key = String(cId);
      
      if (!groups[key]) {
        const campaign = campaignsMap.get(cId);
        groups[key] = {
          name: campaign ? `${campaign.campaign_code} - ${campaign.campaign_name}` : 'Default / No Campaign',
          items: []
        };
      }
      groups[key].items.push(item);
    });
    
    return groups;
  }, [filteredQueue, campaignsMap]);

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
            <span className="w-2 h-2 rounded-full bg-primary"></span> Sent
          </span>
          <span className="font-headline-lg text-headline-lg text-on-surface">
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
        <div className="p-4 border-b border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-md bg-surface-bright">
          <div className="flex flex-wrap items-center gap-sm">
            {/* Search Input */}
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
            
            {/* Campaign Selector Dropdown Filter */}
            <div className="flex items-center gap-xs">
              <span className="text-xs text-on-surface-variant font-medium">Campaign:</span>
              <select
                value={selectedCampaignId}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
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
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => alert('Filter options.')}
              className="p-2 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined">filter_list</span>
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
                <th className="p-4 font-medium sticky top-0 bg-surface-bright z-10 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="font-body-md text-body-md text-on-surface divide-y divide-outline-variant/20">
              {filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-xl text-center text-on-surface-variant">
                    No items in queue matching filters. Use 'Generate Queue' or sync a Google Sheet.
                  </td>
                </tr>
              ) : (
                Object.keys(groupedQueue).map(groupKey => {
                  const group = groupedQueue[groupKey];
                  return (
                    <React.Fragment key={groupKey}>
                      {/* Campaign Group Divider Header Row */}
                      <tr className="bg-surface-container-low border-y border-outline-variant/30">
                        <td colSpan={10} className="px-4 py-2 text-xs font-bold text-primary uppercase tracking-wider">
                          Campaign: {group.name} ({group.items.length} items)
                        </td>
                      </tr>
                      
                      {/* Group Items */}
                      {group.items.map((item) => (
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
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4 border-t border-outline-variant/30 flex items-center justify-between bg-surface-bright">
          <span className="font-body-md text-body-md text-on-surface-variant">
            Showing 1 to {filteredQueue.length} of {queue.length} entries
          </span>
        </div>
      </div>
    </div>
  );
};
