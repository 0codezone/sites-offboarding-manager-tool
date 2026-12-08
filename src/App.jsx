import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  DatabaseBackup,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  PlusCircle,
  Settings,
  Table2,
  X,
} from 'lucide-react';
import { apiClient } from './api/client.js';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import ReminderModal from './components/ReminderModal.jsx';
import SiteDetailsModal from './components/SiteDetailsModal.jsx';
import SiteForm from './components/SiteForm.jsx';
import AddSitePage from './pages/AddSitePage.jsx';
import BackupRestorePage from './pages/BackupRestorePage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ImportExportPage from './pages/ImportExportPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import SitesTablePage from './pages/SitesTablePage.jsx';
import TrackerPage from './pages/TrackerPage.jsx';
import { formatDate } from './utils/formatters.js';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'sites', label: 'All Offboarding Sites', icon: Table2 },
  { id: 'add-site', label: 'Add New Site', icon: PlusCircle },
  { id: 'tracker', label: '90 Days Deletion Tracker', icon: CalendarClock },
  { id: 'import-export', label: 'Import / Export', icon: FileSpreadsheet },
  { id: 'backup-restore', label: 'Backup & Restore', icon: DatabaseBackup },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activeRoute, setActiveRoute] = useState('dashboard');
  const [tableInitialFilters, setTableInitialFilters] = useState(null);
  const [backupInitialTab, setBackupInitialTab] = useState('backup');

  const [loading, setLoading] = useState(true);
  const [appInfo, setAppInfo] = useState(null);
  const [settings, setSettings] = useState({
    app_name: 'Site Offboarding Manager',
    date_format: 'DD MMM YYYY',
    default_page_size: '25',
    reminders_enabled: 'true',
    desktop_notifications_enabled: 'true',
  });
  const [sites, setSites] = useState([]);
  const [dashboardData, setDashboardData] = useState(null);
  const [trackerData, setTrackerData] = useState({
    upcoming: [],
    dueToday: [],
    overdue: [],
    deleted: [],
  });
  const [activityLogs, setActivityLogs] = useState([]);

  const [viewSite, setViewSite] = useState(null);
  const [editSite, setEditSite] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [markDeletedTarget, setMarkDeletedTarget] = useState(null);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const hasShownStartupReminderRef = useRef(false);

  const [toasts, setToasts] = useState([]);

  const notify = useCallback((type, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    const [info, loadedSettings, allSites, dash, tracker, logs] = await Promise.all([
      apiClient.getAppInfo(),
      apiClient.getSettings(),
      apiClient.listSites(),
      apiClient.getDashboardData(),
      apiClient.getTrackerData(),
      apiClient.listActivityLogs(200),
    ]);

    setAppInfo(info);
    setSettings(loadedSettings);
    setSites(allSites);
    setDashboardData(dash);
    setTrackerData(tracker);
    setActivityLogs(logs);

    if (loadedSettings?.app_name) {
      document.title = loadedSettings.app_name;
    }

    return { loadedSettings, tracker };
  }, []);

  useEffect(() => {
    let mounted = true;
    refreshAll()
      .then(({ loadedSettings, tracker }) => {
        if (!mounted) return;
        if (!hasShownStartupReminderRef.current) {
          hasShownStartupReminderRef.current = true;
          const remindersEnabled = loadedSettings?.reminders_enabled !== 'false';
          const overdueCount = tracker?.overdue?.length || 0;
          const dueTodayCount = tracker?.dueToday?.length || 0;
          const dueCount = overdueCount + dueTodayCount;

          if (remindersEnabled && dueCount > 0) {
            setReminderOpen(true);
          }

          if (
            loadedSettings?.desktop_notifications_enabled === 'true' &&
            dueCount > 0 &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            const parts = [];
            if (overdueCount > 0) parts.push(`${overdueCount} overdue`);
            if (dueTodayCount > 0) parts.push(`${dueTodayCount} due today`);
            new Notification('Site Offboarding Manager — Deletion Reminder', {
              body: `${parts.join(' and ')} for 90-day deletion review.`,
            });
          }
        }
      })
      .catch((err) => {
        if (mounted) notify('error', err.message || 'Failed to load local SQLite database.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [refreshAll, notify]);

  const handleNavigate = useCallback((route, options = null) => {
    if (route === 'sites' && options) {
      setTableInitialFilters(options);
    }
    if (route === 'backup-restore') {
      setBackupInitialTab(options?.tab || 'backup');
    }
    setActiveRoute(route);
  }, []);

  const handleQuickSearch = useCallback((query) => {
    setTableInitialFilters({ search: query });
    setActiveRoute('sites');
  }, []);

  const handleCreateSite = async (payload) => {
    try {
      const created = await apiClient.createSite(payload);
      await refreshAll();
      notify(
        'success',
        `Added "${created.domain_name}" (Due ${formatDate(created.deletion_due_date, settings.date_format)}).`
      );
      setActiveRoute('sites');
    } catch (err) {
      notify('error', err.message || 'Failed to save website record.');
      throw err;
    }
  };

  const handleUpdateSite = async (payload) => {
    if (!editSite) return;
    setEditSaving(true);
    try {
      const updated = await apiClient.updateSite(editSite.id, payload);
      await refreshAll();
      if (viewSite?.id === updated.id) setViewSite(updated);
      setEditSite(null);
      notify('success', `Updated "${updated.domain_name}".`);
    } catch (err) {
      notify('error', err.message || 'Failed to update website record.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmMarkDeleted = async () => {
    if (!markDeletedTarget) return;
    setActionBusy(true);
    try {
      const updated = await apiClient.markSiteDeleted(markDeletedTarget.id);
      await refreshAll();
      if (viewSite?.id === updated.id) setViewSite(updated);
      setMarkDeletedTarget(null);
      notify('success', `"${updated.domain_name}" marked as deleted.`);
    } catch (err) {
      notify('error', err.message || 'Failed to mark website as deleted.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDeleteRecord = async () => {
    if (!deleteRecordTarget) return;
    setActionBusy(true);
    try {
      const res = await apiClient.deleteSiteRecord(deleteRecordTarget.id);
      await refreshAll();
      if (viewSite?.id === deleteRecordTarget.id) setViewSite(null);
      setDeleteRecordTarget(null);
      notify('success', `Removed "${res.domain_name}" from database.`);
    } catch (err) {
      notify('error', err.message || 'Failed to delete record.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleExportExcel = async (scope, filteredIds = []) => {
    try {
      const res = await apiClient.exportSitesToExcel({ scope, filteredIds });
      await refreshAll();
      notify('success', `Downloaded ${res.filename}.`);
    } catch (err) {
      notify('error', err.message || 'Excel export failed.');
    }
  };

  const handleSaveSettings = async (updates) => {
    try {
      await apiClient.updateSettings(updates);
      await refreshAll();
      notify('success', 'Settings saved.');
    } catch (err) {
      notify('error', err.message || 'Failed to save settings.');
    }
  };

  const dateFormat = settings?.date_format || 'DD MMM YYYY';
  const alertCount = (trackerData?.overdue?.length || 0) + (trackerData?.dueToday?.length || 0);
  const pendingCount = sites.filter((s) => !s.is_deleted).length;
  const deletedCount = sites.filter((s) => s.is_deleted).length;

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden">
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white shrink-0">
            <Globe className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              {settings?.app_name || 'Site Offboarding Manager'}
            </div>
            <div className="text-[11px] text-slate-500">Local Web App • SQLite</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'tracker' && alertCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isActive ? 'bg-red-500 text-white' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-4 py-3 text-[11px] text-slate-500 space-y-0.5">
          <div className="flex items-center justify-between">
            <span>Total Records</span>
            <span className="font-semibold text-slate-800 tabular-nums">{sites.length}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Version</span>
            <span className="font-mono">v{appInfo?.appVersion || '1.0.0'}</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 shrink-0 border-b border-slate-200 bg-white px-6 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Today: <span className="font-medium text-slate-800">{formatDate(appInfo?.todayISO, dateFormat)}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setReminderOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <BellRing className={`h-3.5 w-3.5 ${alertCount > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
              <span>Reminders</span>
              {alertCount > 0 && (
                <span className="rounded-full bg-red-100 px-1.5 py-0.2 text-[11px] font-semibold text-red-700">
                  {alertCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              Loading local SQLite database...
            </div>
          ) : (
            <>
              {activeRoute === 'dashboard' && (
                <DashboardPage
                  dashboardData={dashboardData}
                  recentLogs={activityLogs}
                  dateFormat={dateFormat}
                  onNavigate={handleNavigate}
                  onQuickSearch={handleQuickSearch}
                  onViewSite={(s) => setViewSite(s)}
                  onMarkDeleted={(s) => setMarkDeletedTarget(s)}
                />
              )}

              {activeRoute === 'sites' && (
                <SitesTablePage
                  sites={sites}
                  dateFormat={dateFormat}
                  defaultPageSize={Number(settings?.default_page_size) || 25}
                  initialFilters={tableInitialFilters}
                  onClearInitialFilters={() => setTableInitialFilters(null)}
                  onAddNew={() => handleNavigate('add-site')}
                  onViewSite={(s) => setViewSite(s)}
                  onEditSite={(s) => setEditSite(s)}
                  onMarkDeleted={(s) => setMarkDeletedTarget(s)}
                  onDeleteRecord={(s) => setDeleteRecordTarget(s)}
                  onExportFiltered={(ids) =>
                    handleExportExcel(ids.length === sites.length ? 'all' : 'filtered', ids)
                  }
                />
              )}

              {activeRoute === 'add-site' && (
                <AddSitePage
                  dateFormat={dateFormat}
                  todayISO={appInfo?.todayISO}
                  onCreateSite={handleCreateSite}
                  onCancel={() => handleNavigate('sites')}
                />
              )}

              {activeRoute === 'tracker' && (
                <TrackerPage
                  trackerData={trackerData}
                  dateFormat={dateFormat}
                  onViewSite={(s) => setViewSite(s)}
                  onMarkDeleted={(s) => setMarkDeletedTarget(s)}
                  onReviewReminders={() => setReminderOpen(true)}
                />
              )}

              {activeRoute === 'import-export' && (
                <ImportExportPage
                  sitesCount={sites.length}
                  pendingCount={pendingCount}
                  deletedCount={deletedCount}
                  dateFormat={dateFormat}
                  onImportComplete={async (res) => {
                    await refreshAll();
                    notify(
                      'success',
                      `Imported ${res.inserted} new, updated ${res.updated}, skipped ${res.skipped}.`
                    );
                  }}
                  onExportScope={(scope) => handleExportExcel(scope)}
                  notify={notify}
                />
              )}

              {activeRoute === 'backup-restore' && (
                <BackupRestorePage
                  key={backupInitialTab}
                  appInfo={appInfo}
                  settings={settings}
                  activityLogs={activityLogs}
                  initialTab={backupInitialTab}
                  onBackupCreated={refreshAll}
                  onRestoreComplete={refreshAll}
                  notify={notify}
                />
              )}

              {activeRoute === 'settings' && (
                <SettingsPage
                  settings={settings}
                  appInfo={appInfo}
                  onSaveSettings={handleSaveSettings}
                />
              )}
            </>
          )}
        </main>
      </div>

      <SiteDetailsModal
        site={viewSite}
        dateFormat={dateFormat}
        onClose={() => setViewSite(null)}
        onEdit={(s) => {
          setViewSite(null);
          setEditSite(s);
        }}
        onMarkDeleted={(s) => setMarkDeletedTarget(s)}
        onDeleteRecord={(s) => setDeleteRecordTarget(s)}
      />

      {editSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-4xl rounded-lg border border-slate-200 bg-slate-50 shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 rounded-t-lg">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Edit Website: {editSite.domain_name}
                </h2>
                <p className="text-xs text-slate-500">
                  Automatic 90-day fields recalculate if Offboarding Creation Date changes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditSite(null)}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-6">
              <SiteForm
                initialData={editSite}
                dateFormat={dateFormat}
                todayISO={appInfo?.todayISO}
                submitLabel="Save Changes"
                onSubmit={handleUpdateSite}
                onCancel={() => setEditSite(null)}
                submitting={editSaving}
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(markDeletedTarget)}
        title="Have you actually deleted this website?"
        message="Confirm only after the website, DNS, or hosting resources have been manually deleted outside this application. The record will remain in the database with today's deletion date."
        variant="warning"
        confirmLabel="Confirm Deletion"
        cancelLabel="Cancel"
        loading={actionBusy}
        details={
          markDeletedTarget
            ? [
                { label: 'Domain Name', value: markDeletedTarget.domain_name },
                { label: 'Ticket', value: markDeletedTarget.ticket || '—' },
                {
                  label: 'Deletion Due Date',
                  value: formatDate(markDeletedTarget.deletion_due_date, dateFormat),
                },
              ]
            : []
        }
        onConfirm={handleConfirmMarkDeleted}
        onCancel={() => setMarkDeletedTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteRecordTarget)}
        title="Delete Database Record?"
        message="This will permanently remove the record from the local SQLite database. If you want to keep historical tracking after decommission, use 'Mark as Deleted' instead."
        variant="danger"
        confirmLabel="Delete Record"
        cancelLabel="Cancel"
        loading={actionBusy}
        details={
          deleteRecordTarget
            ? [
                { label: 'Domain Name', value: deleteRecordTarget.domain_name },
                { label: 'Ticket', value: deleteRecordTarget.ticket || '—' },
                { label: 'Status', value: deleteRecordTarget.ninety_days_status },
              ]
            : []
        }
        onConfirm={handleConfirmDeleteRecord}
        onCancel={() => setDeleteRecordTarget(null)}
      />

      <ReminderModal
        open={reminderOpen}
        overdue={trackerData?.overdue || []}
        dueToday={trackerData?.dueToday || []}
        dateFormat={dateFormat}
        onClose={() => setReminderOpen(false)}
        onOpenTracker={() => {
          setReminderOpen(false);
          setActiveRoute('tracker');
        }}
        onMarkDeleted={(site) => {
          setReminderOpen(false);
          setMarkDeletedTarget(site);
        }}
      />

      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 shadow-lg text-xs ${
              t.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
