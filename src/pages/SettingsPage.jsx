import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';

export default function SettingsPage({
  settings,
  appInfo,
  onSaveSettings,
}) {
  const [form, setForm] = useState({
    app_name: settings?.app_name || 'Site Offboarding Manager',
    date_format: settings?.date_format || 'DD MMM YYYY',
    default_page_size: settings?.default_page_size || '25',
    default_backup_dir: settings?.default_backup_dir || '',
    reminders_enabled: settings?.reminders_enabled !== 'false',
    desktop_notifications_enabled: settings?.desktop_notifications_enabled !== 'false',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        app_name: settings.app_name || 'Site Offboarding Manager',
        date_format: settings.date_format || 'DD MMM YYYY',
        default_page_size: settings.default_page_size || '25',
        default_backup_dir: settings.default_backup_dir || '',
        reminders_enabled: settings.reminders_enabled !== 'false',
        desktop_notifications_enabled: settings.desktop_notifications_enabled !== 'false',
      });
    }
  }, [settings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (
        form.desktop_notifications_enabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'default'
      ) {
        Notification.requestPermission().catch(() => {});
      }
      await onSaveSettings({
        app_name: form.app_name.trim() || 'Site Offboarding Manager',
        date_format: form.date_format,
        default_page_size: String(form.default_page_size),
        default_backup_dir: form.default_backup_dir.trim(),
        reminders_enabled: form.reminders_enabled ? 'true' : 'false',
        desktop_notifications_enabled: form.desktop_notifications_enabled ? 'true' : 'false',
      });
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none';

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          Configure display formatting, table defaults, reminder preferences, and inspect local storage paths.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            General & Display
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Application Name
              </label>
              <input
                type="text"
                value={form.app_name}
                onChange={(e) => setForm((f) => ({ ...f, app_name: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Date Display Format
              </label>
              <select
                value={form.date_format}
                onChange={(e) => setForm((f) => ({ ...f, date_format: e.target.value }))}
                className={inputClass}
              >
                <option value="DD MMM YYYY">01 Dec 2026 (DD MMM YYYY)</option>
                <option value="YYYY-MM-DD">2026-12-01 (YYYY-MM-DD)</option>
                <option value="DD/MM/YYYY">01/12/2026 (DD/MM/YYYY)</option>
                <option value="MM/DD/YYYY">12/01/2026 (MM/DD/YYYY)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Table Page Size
              </label>
              <select
                value={form.default_page_size}
                onChange={(e) => setForm((f) => ({ ...f, default_page_size: e.target.value }))}
                className={inputClass}
              >
                {[10, 25, 50, 100, 250].map((n) => (
                  <option key={n} value={String(n)}>
                    {n} rows per page
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Custom Local Backup Folder (optional)
              </label>
              <input
                type="text"
                placeholder={appInfo?.defaultBackupsDir || 'Leave blank for default backup folder'}
                value={form.default_backup_dir}
                onChange={(e) => setForm((f) => ({ ...f, default_backup_dir: e.target.value }))}
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            Reminder Preferences
          </h2>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.reminders_enabled}
              onChange={(e) => setForm((f) => ({ ...f, reminders_enabled: e.target.checked }))}
              className="mt-0.5"
            />
            <div>
              <div className="text-sm font-medium text-slate-800">
                Show startup reminder dialog for due & overdue websites
              </div>
              <div className="text-xs text-slate-500">
                Displays a single summary popup when opening the web dashboard if any site has reached its 90-day due date.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.desktop_notifications_enabled}
              onChange={(e) =>
                setForm((f) => ({ ...f, desktop_notifications_enabled: e.target.checked }))
              }
              className="mt-0.5"
            />
            <div>
              <div className="text-sm font-medium text-slate-800">
                Enable browser notifications for due & overdue alerts
              </div>
              <div className="text-xs text-slate-500">
                Uses the browser Notification API when permitted to alert you if sites are due or overdue.
              </div>
            </div>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs">
        <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
          Local Storage & Application Info
        </h2>

        <div>
          <div className="font-medium text-slate-700">SQLite Database Location</div>
          <div className="font-mono text-[11px] text-slate-500 break-all mt-0.5">
            {appInfo?.dbPath || 'Loading...'}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <div className="font-medium text-slate-700">Active Backup Folder</div>
          <div className="font-mono text-[11px] text-slate-500 break-all mt-0.5">
            {appInfo?.backupsDir || 'Loading...'}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <span className="font-medium text-slate-700">Application Version</span>
          <span className="font-mono text-slate-800">v{appInfo?.appVersion || '1.0.0'}</span>
        </div>
      </div>
    </div>
  );
}
