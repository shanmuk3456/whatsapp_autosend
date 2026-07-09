import React, { useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { Card, Button, StatusBadge } from '../components/UI';

export const Campaigns: React.FC = () => {
  const {
    campaigns,
    activeCampaignSummary,
    refreshCampaigns,
    loadCampaignSummary,
    createCampaign,
    deleteCampaign,
    startCampaign,
    pauseCampaign,
    resumeCampaign,
    stopCampaign,
    runCampaignNow,
    isRequestPending,
  } = useApp();

  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Form state
  const [campaignName, setCampaignName] = useState('');
  const [description, setDescription] = useState('');
  const [reminderValue, setReminderValue] = useState(6);
  const [maxReminders, setMaxReminders] = useState(4);
  const [startImmediately, setStartImmediately] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Sync campaigns list on mount
  useEffect(() => {
    refreshCampaigns();
  }, [refreshCampaigns]);

  // Sync campaign summary when active item changes
  useEffect(() => {
    if (selectedCampaignId !== null) {
      loadCampaignSummary(selectedCampaignId);
    }
  }, [selectedCampaignId, loadCampaignSummary]);

  const handleOpenCreateModal = () => {
    setCampaignName('');
    setDescription('');
    setReminderValue(6);
    setMaxReminders(4);
    setStartImmediately(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName.trim()) {
      setFormError('Please enter a campaign name.');
      return;
    }
    
    try {
      setFormError(null);
      const payload = {
        campaign_name: campaignName,
        description: description || undefined,
        reminder_interval_value: reminderValue,
        reminder_interval_unit: 'Hours',
        max_reminders: maxReminders,
      };
      
      const newCampaign = await createCampaign(payload);
      if (startImmediately) {
        await startCampaign(newCampaign.id);
      }
      setIsModalOpen(false);
      setSelectedCampaignId(newCampaign.id);
    } catch (err: any) {
      const detail = err.response?.data?.detail || err.message || 'Failed to create campaign.';
      setFormError(typeof detail === 'string' ? detail : JSON.stringify(detail));
    }
  };

  const handleDelete = async (id: number) => {
    if (window.confirm('Are you sure you want to delete this campaign? Existing queue items will remain but will be disassociated.')) {
      await deleteCampaign(id);
      if (selectedCampaignId === id) {
        setSelectedCampaignId(null);
      }
    }
  };


  return (
    <div className="max-w-7xl mx-auto space-y-lg">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-headline-md text-headline-md text-on-surface">Campaign Manager</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Build, run, and track campaign-based automated reminder sequences.
          </p>
        </div>
        <Button
          variant="primary"
          icon="add"
          disabled={isRequestPending}
          onClick={handleOpenCreateModal}
        >
          Create Campaign
        </Button>
      </div>

      {campaigns.length === 0 ? (
        // Clean empty state with CTA
        <div className="bg-surface-container-lowest rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 p-2xl text-center flex flex-col items-center justify-center min-h-[350px]">
          <div className="w-16 h-16 bg-surface-container rounded-full flex items-center justify-center mb-md border border-outline-variant">
            <span className="material-symbols-outlined text-outline text-[32px]">campaign</span>
          </div>
          <h3 className="font-title-lg text-title-lg text-on-surface mb-xs">No Campaigns Created</h3>
          <p className="font-body-md text-body-md text-on-surface-variant mb-lg" style={{ maxWidth: '480px', width: '100%', margin: '0 auto 24px auto' }}>
            Get started by setting up your first cess payment campaign. Link your targets, contacts, and audio parameters.
          </p>
          <Button
            variant="primary"
            icon="add"
            disabled={isRequestPending}
            onClick={handleOpenCreateModal}
          >
            Create Your First Campaign
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Campaigns Table List (8 cols or full if no selection) */}
          <div className={`${selectedCampaignId ? 'lg:col-span-7' : 'lg:col-span-12'} transition-all duration-300`}>
            <Card title="Active Campaigns">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-outline-variant/30 text-label-md font-label-md text-on-surface-variant">
                      <th className="py-sm px-md">Campaign Code</th>
                      <th className="py-sm px-md">Name</th>
                      <th className="py-sm px-md">Type</th>
                      <th className="py-sm px-md">Status</th>
                      <th className="py-sm px-md">Interval</th>
                      <th className="py-sm px-md text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCampaignId(c.id)}
                        className={`border-b border-outline-variant/20 hover:bg-surface-container-low transition-colors cursor-pointer text-body-md ${
                          selectedCampaignId === c.id ? 'bg-primary/5 font-medium' : ''
                        }`}
                      >
                        <td className="py-md px-md font-mono text-sm text-primary">{c.campaign_code}</td>
                        <td className="py-md px-md text-on-surface">{c.campaign_name}</td>
                        <td className="py-md px-md text-on-surface-variant">{c.campaign_type}</td>
                        <td className="py-md px-md">
                          <StatusBadge status={c.status === 'Running' ? 'Live' : c.status === 'Paused' ? 'Warning' : c.status === 'Cancelled' ? 'Error' : 'Default'} label={c.status} />
                        </td>
                        <td className="py-md px-md text-on-surface-variant text-sm">
                          {c.reminder_interval_value} {c.reminder_interval_unit}
                        </td>
                        <td className="py-md px-md text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => handleDelete(c.id)}
                            disabled={isRequestPending}
                            className="text-error hover:text-error/80 p-xs rounded transition-colors"
                            title="Delete Campaign"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {/* Details Drawer Panel (5 cols) */}
          {selectedCampaignId && activeCampaignSummary && (
            <div className="lg:col-span-5 space-y-lg">
              <Card
                title={activeCampaignSummary.details.campaign_name}
                rightHeaderAction={
                  <button
                    onClick={() => setSelectedCampaignId(null)}
                    className="text-on-surface-variant hover:text-on-surface p-xs rounded"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                }
              >
                <div className="space-y-lg">
                  {/* Campaign Description & Metadata */}
                  <div className="space-y-sm text-sm border-b border-outline-variant/30 pb-md">
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">Campaign Code</span>
                      <span className="font-mono text-primary font-medium">{activeCampaignSummary.details.campaign_code}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">Type</span>
                      <span className="text-on-surface">{activeCampaignSummary.details.campaign_type}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">Status</span>
                      <StatusBadge status={activeCampaignSummary.details.status === 'Running' || activeCampaignSummary.details.status === 'Waiting' || activeCampaignSummary.details.status === 'Dispatching' || activeCampaignSummary.details.status === 'GeneratingQueue' || activeCampaignSummary.details.status === 'CheckingPayments' ? 'Live' : activeCampaignSummary.details.status === 'Paused' ? 'Warning' : activeCampaignSummary.details.status === 'Cancelled' ? 'Error' : 'Default'} label={activeCampaignSummary.details.status} />
                    </div>
                    {activeCampaignSummary.details.last_scheduler_run && (
                      <div className="flex justify-between text-xs text-on-surface-variant">
                        <span>Last Scheduler Run</span>
                        <span>{new Date(activeCampaignSummary.details.last_scheduler_run).toLocaleString()}</span>
                      </div>
                    )}
                    {activeCampaignSummary.details.last_sheet_sync && (
                      <div className="flex justify-between text-xs text-on-surface-variant">
                        <span>Last Sheet Sync</span>
                        <span>{new Date(activeCampaignSummary.details.last_sheet_sync).toLocaleString()}</span>
                      </div>
                    )}
                    {activeCampaignSummary.statistics.next_reminder_time && (
                      <div className="flex justify-between text-xs text-on-surface-variant">
                        <span>Next Reminder Time</span>
                        <span>{new Date(activeCampaignSummary.statistics.next_reminder_time).toLocaleString()}</span>
                      </div>
                    )}
                    {activeCampaignSummary.details.description && (
                      <div className="pt-xs">
                        <span className="text-on-surface-variant block mb-xs">Description</span>
                        <p className="text-on-surface bg-surface-container p-sm rounded-lg text-xs leading-relaxed">
                          {activeCampaignSummary.details.description}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Operational Status Transitions Actions */}
                  <div className="space-y-sm">
                    <h4 className="font-label-lg text-label-lg text-on-surface-variant">Execution Controls</h4>
                    <div className="flex flex-wrap gap-xs">
                      {activeCampaignSummary.details.status === 'Draft' && (
                        <Button
                          variant="primary"
                          icon="play_arrow"
                          disabled={isRequestPending}
                          onClick={() => startCampaign(activeCampaignSummary.details.id)}
                        >
                          Start Campaign
                        </Button>
                      )}
                      
                      {(activeCampaignSummary.details.status === 'Running' || activeCampaignSummary.details.status === 'Waiting' || activeCampaignSummary.details.status === 'Dispatching' || activeCampaignSummary.details.status === 'GeneratingQueue' || activeCampaignSummary.details.status === 'CheckingPayments') && (
                        <>
                          <Button
                            variant="outline"
                            icon="pause"
                            disabled={isRequestPending}
                            onClick={() => pauseCampaign(activeCampaignSummary.details.id)}
                          >
                            Pause
                          </Button>
                          <Button
                            variant="outline"
                            className="border-error/50 text-error hover:bg-error-container/20"
                            icon="stop"
                            disabled={isRequestPending}
                            onClick={() => stopCampaign(activeCampaignSummary.details.id)}
                          >
                            Stop
                          </Button>
                        </>
                      )}

                      {activeCampaignSummary.details.status === 'Paused' && (
                        <>
                          <Button
                            variant="primary"
                            icon="play_arrow"
                            disabled={isRequestPending}
                            onClick={() => resumeCampaign(activeCampaignSummary.details.id)}
                          >
                            Resume
                          </Button>
                          <Button
                            variant="outline"
                            className="border-error/50 text-error hover:bg-error-container/20"
                            icon="stop"
                            disabled={isRequestPending}
                            onClick={() => stopCampaign(activeCampaignSummary.details.id)}
                          >
                            Stop
                          </Button>
                        </>
                      )}

                      {activeCampaignSummary.details.status === 'Cancelled' && (
                        <p className="text-error text-xs font-medium">This campaign was cancelled manually. No further updates allowed.</p>
                      )}
                    </div>
                  </div>

                  {/* Trigger Scheduler Action Link */}
                  {(activeCampaignSummary.details.status === 'Running' || activeCampaignSummary.details.status === 'Waiting' || activeCampaignSummary.details.status === 'Dispatching' || activeCampaignSummary.details.status === 'GeneratingQueue' || activeCampaignSummary.details.status === 'CheckingPayments') && (
                    <div className="bg-primary/5 rounded-xl border border-primary/20 p-md flex items-center justify-between">
                      <div className="space-y-xs">
                        <h5 className="font-label-lg text-label-lg text-on-primary-container">Scheduler Control</h5>
                        <p className="text-xs text-on-primary-container-variant">Trigger one automated sheet sync and reminder cycle immediately.</p>
                      </div>
                      <Button
                        variant="primary"
                        icon="sync"
                        disabled={isRequestPending}
                        onClick={() => runCampaignNow(activeCampaignSummary.details.id)}
                      >
                        Run Now
                      </Button>
                    </div>
                  )}

                  {/* Statistics Chart Grid */}
                  <div className="space-y-sm border-t border-outline-variant/30 pt-md">
                    <h4 className="font-label-lg text-label-lg text-on-surface-variant">Campaign Statistics</h4>
                    <div className="grid grid-cols-2 gap-sm">
                      <div className="bg-surface-container p-sm rounded-lg flex flex-col">
                        <span className="text-label-md text-on-surface-variant">Total Records</span>
                        <span className="text-headline-sm font-medium text-on-surface">
                          {activeCampaignSummary.statistics.total}
                        </span>
                      </div>
                      <div className="bg-surface-container p-sm rounded-lg flex flex-col">
                        <span className="text-label-md text-on-surface-variant">Pending Reminders</span>
                        <span className="text-headline-sm font-medium text-primary">
                          {activeCampaignSummary.statistics.pending}
                        </span>
                      </div>
                      <div className="bg-surface-container p-sm rounded-lg flex flex-col">
                        <span className="text-label-md text-on-surface-variant">Completed (Sent)</span>
                        <span className="text-headline-sm font-medium text-emerald-600">
                          {activeCampaignSummary.statistics.completed}
                        </span>
                      </div>
                      <div className="bg-surface-container p-sm rounded-lg flex flex-col">
                        <span className="text-label-md text-on-surface-variant">Failed (Error)</span>
                        <span className="text-headline-sm font-medium text-error">
                          {activeCampaignSummary.statistics.failed}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Campaign Performance & Health Indicators */}
                  <div className="space-y-sm border-t border-outline-variant/30 pt-md">
                    <h4 className="font-label-lg text-label-lg text-on-surface-variant">Campaign Performance & Health</h4>
                    
                    {/* Progress Bar & Success Rate */}
                    <div className="space-y-xs">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-on-surface-variant font-medium">Cess Success Rate</span>
                        <span className="font-semibold text-primary">{activeCampaignSummary.details.success_rate || 0}%</span>
                      </div>
                      <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-primary h-full transition-all duration-500"
                          style={{ width: `${activeCampaignSummary.details.success_rate || 0}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-sm pt-xs">
                      <div className="bg-surface-container p-sm rounded-lg flex flex-col justify-between">
                        <span className="text-xs text-on-surface-variant">Average Speed</span>
                        <span className="text-sm font-semibold text-on-surface mt-1">
                          {activeCampaignSummary.details.average_completion_time ? `${(activeCampaignSummary.details.average_completion_time / 60).toFixed(1)}m` : '--'}
                        </span>
                      </div>
                      <div className="bg-surface-container p-sm rounded-lg flex flex-col justify-between">
                        <span className="text-xs text-on-surface-variant">Campaign Health</span>
                        <div className="mt-1">
                           <StatusBadge
                             status={
                               activeCampaignSummary.details.campaign_health === 'Healthy' || activeCampaignSummary.details.campaign_health === 'Scheduler Running' || activeCampaignSummary.details.campaign_health === 'Completed' ? 'Live' :
                               activeCampaignSummary.details.campaign_health === 'Paused' ? 'Warning' : 'Error'
                             }
                             label={activeCampaignSummary.details.campaign_health || 'Healthy'}
                           />
                         </div>
                       </div>
                     </div>
                   </div>

                  {/* Recent Reminder History List */}
                  <div className="space-y-sm border-t border-outline-variant/30 pt-md">
                    <h4 className="font-label-lg text-label-lg text-on-surface-variant">Recent Reminder History</h4>
                    {activeCampaignSummary.history_summary.length === 0 ? (
                      <p className="text-xs text-on-surface-variant italic">No reminder history recorded yet.</p>
                    ) : (
                      <div className="space-y-xs max-h-[220px] overflow-y-auto pr-xs">
                        {activeCampaignSummary.history_summary.map((h: any) => (
                          <div key={h.id} className="text-xs bg-surface-container-low p-sm rounded border border-outline-variant/10 flex flex-col gap-xs">
                            <div className="flex justify-between items-center">
                              <span className="font-semibold text-on-surface">{h.recipient_name}</span>
                              <StatusBadge
                                status={
                                  h.status === 'sent' ? 'Live' :
                                  h.status === 'failed' ? 'Error' :
                                  h.status === 'skipped' ? 'Warning' : 'Default'
                                }
                                label={`Reminder #${h.reminder_number} - ${h.status}`}
                              />
                            </div>
                            <div className="flex justify-between text-on-surface-variant text-[10px]">
                              <span>Phone: {h.phone_number}</span>
                              <span>
                                {h.execution_time ? new Date(h.execution_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                            </div>
                            {h.worker_result && (
                              <p className="text-[10px] text-on-surface-variant bg-surface-container p-xs rounded leading-relaxed mt-xs">
                                <strong>Feedback:</strong> {h.worker_result}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Logs List inside Details Panel */}
                  <div className="space-y-sm border-t border-outline-variant/30 pt-md">
                    <h4 className="font-label-lg text-label-lg text-on-surface-variant">Recent Activity</h4>
                    {activeCampaignSummary.recent_logs.length === 0 ? (
                      <p className="text-xs text-on-surface-variant italic">No activity logged for this campaign yet.</p>
                    ) : (
                      <div className="space-y-xs max-h-[220px] overflow-y-auto pr-xs">
                        {activeCampaignSummary.recent_logs.map((log: any) => (
                          <div key={log.id} className="text-xs bg-surface-container-low p-sm rounded border border-outline-variant/10 flex justify-between gap-sm">
                            <div className="min-w-0">
                              <span className="font-semibold block text-on-surface truncate">{log.name}</span>
                              <span className="text-on-surface-variant leading-relaxed">{log.reason}</span>
                            </div>
                            <span className="text-outline shrink-0 font-mono text-[10px]">
                              {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Creation Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 backdrop-blur-md p-md" style={{ zIndex: 150 }}>
          <div 
            className="bg-surface-container-lowest rounded-2xl shadow-2xl border border-outline-variant/30 overflow-hidden flex flex-col"
            style={{ 
              width: '100%', 
              maxWidth: '700px', 
              minWidth: '280px',
              maxHeight: '90vh'
            }}
          >
            <div className="px-lg py-md border-b border-outline-variant/30 flex justify-between items-center bg-surface-container">
              <h3 className="font-title-lg text-title-lg text-on-surface">Create Reminder Campaign</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-xs rounded cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <form onSubmit={handleCreateSubmit} className="flex-1 overflow-y-auto p-lg space-y-md custom-scrollbar">
              {formError && (
                <div className="bg-error-container/20 border border-error-container/40 p-sm rounded-lg text-on-error-container text-xs">
                  {formError}
                </div>
              )}

              {/* Form fields grid */}
              <div className="space-y-md">
                <div className="space-y-xs">
                  <label className="font-label-md text-label-md text-on-surface-variant block">Campaign Name *</label>
                  <input
                    type="text"
                    required
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    placeholder="e.g. 2026 Library Cess campaign"
                    className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-md py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-xs">
                  <label className="font-label-md text-label-md text-on-surface-variant block">Description (Optional)</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the scope of this reminder run..."
                    className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-md py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:border-primary min-h-[80px]"
                  />
                </div>

                {/* Grid block for interval / max reminders */}
                <div className="grid grid-cols-2 gap-sm">
                  <div className="space-y-xs">
                    <label className="font-label-md text-label-md text-on-surface-variant block">Reminder Interval (Hours)</label>
                    <input
                      type="number"
                      min="1"
                      value={reminderValue}
                      onChange={(e) => setReminderValue(parseInt(e.target.value) || 6)}
                      className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-md py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="space-y-xs">
                    <label className="font-label-md text-label-md text-on-surface-variant block">Maximum Reminders</label>
                    <input
                      type="number"
                      min="1"
                      value={maxReminders}
                      onChange={(e) => setMaxReminders(parseInt(e.target.value) || 4)}
                      className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-md py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="pt-sm">
                  <label className="font-label-md text-label-md text-on-surface-variant flex items-center gap-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={startImmediately}
                      onChange={(e) => setStartImmediately(e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                    <span>Start Campaign Immediately</span>
                  </label>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex justify-end gap-sm pt-md border-t border-outline-variant/20">
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isRequestPending}>
                  Create Campaign
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
