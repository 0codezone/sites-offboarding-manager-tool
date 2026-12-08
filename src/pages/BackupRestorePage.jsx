import React, { useRef, useState } from 'react';
import {
  Database,
  Download,
  History,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { apiClient } from '../api/client.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { formatTimestamp } from '../utils/formatters.js';

export default function BackupRestorePage({
  appInfo,
  settings,
  activityLogs = [],
  initialTab = 'backup',
  onBackupCreated,
  onRestoreComplete,
  notify,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [busy, setBusy] = useState(false);
  const [restoreCandidate, setRestoreCandidate] = useState(null);
  const jsonInputRef = useRef(null);
  const sqliteInputRef = useRef(null);

  const handleExportJson = async () => {
    setBusy(true);
    try {
      const res = await apiClient.downloadJsonBackup();
      notify('success', `JSON backup downloaded (${res.filename}) and saved locally.`);
      await onBackupCreated();
    } catch (err) {
      notify('error', err.message || 'Failed to create JSON backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportSqlite = async () => {
    setBusy(true);
    try {
      const res = await apiClient.downloadSqliteBackup();
      notify('success', `SQLite database backup downloaded (${res.filename}) and saved locally.`);
      await onBackupCreated();
    } catch (err) {
      notify('error', err.message || 'Failed to create SQLite backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleJsonRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const res = await apiClient.inspectJsonBackupFile(file);
      if (!res.valid) {
        notify('error', res.error || 'Invalid JSON backup file.');
        return;
      }
      setRestoreCandidate({ ...res, type: 'json' });
    } catch (err) {
      notify('error', err.message || 'Could not inspect JSON backup.');
    }
  };

  const handleSqliteRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const res = await apiClient.inspectSqliteBackupFile(file);
      if (!res.valid) {
        notify('error', res.error || 'Invalid SQLite backup file.');
        return;
      }
      setRestoreCandidate({ ...res, type: 'sqlite' });
    } catch (err) {
      notify('error', err.message || 'Could not inspect SQLite backup.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreCandidate) return;
    setBusy(true);
    try {
      const res =
        restoreCandidate.type === 'json'
          ? await apiClient.restoreJsonBackup(restoreCandidate.restoreToken)
          : await apiClient.restoreSqliteBackup(restoreCandidate.restoreToken);

      setRestoreCandidate(null);
      notify(
        'success',
        `Restored ${res.restoredCount} site(s). Safety backup saved automatically.`
      );
      await onRestoreComplete();
    } catch (err) {
      notify('error', err.message || 'Database restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleJsonRestoreFile}
        className="hidden"
      />
      <input
        ref={sqliteInputRef}
        type="file"
        accept=".db,.sqlite"
        onChange={handleSqliteRestoreFile}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Backup, Restore & Activity History</h1>
          <p className="text-sm text-slate-500">
            Download portable JSON or SQLite backups, restore previous snapshots safely, and inspect change history.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'backup'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Backup & Restore
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'activity'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Activity History ({activityLogs.length})
          </button>
        </div>
      </div>

      {activeTab === 'backup' ? (
        <div className="space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-semibold text-slate-900 text-sm">Last Backup Status</div>
              {settings?.last_backup_at ? (
                <>
                  <div className="text-slate-600">
                    Last backup ({settings.last_backup_type || 'Backup'}):{' '}
                    <strong>{formatTimestamp(settings.last_backup_at)}</strong>
                  </div>
                  <div className="text-slate-500 break-all font-mono text-[11px]">
                    Saved locally at: {settings.last_backup_path}
                  </div>
                </>
              ) : (
                <div className="text-slate-500">
                  No manual backup created yet. Local server backup folder:{' '}
                  <span className="font-mono">{appInfo?.backupsDir}</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <Download className="h-4 w-4 text-slate-700" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Create & Download Backup</h2>
                  <p className="text-xs text-slate-500">
                    Downloads to your browser and saves a copy in your local backup folder.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-md border border-slate-200 p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">JSON Backup (.json)</div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Human-readable export of all sites, settings, and activity logs.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleExportJson}
                    className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 shrink-0"
                  >
                    Export JSON
                  </button>
                </div>

                <div className="rounded-md border border-slate-200 p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">SQLite Backup (.db)</div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Atomic single-file snapshot of the live SQLite database.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleExportSqlite}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 shrink-0"
                  >
                    Export SQLite
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <RotateCcw className="h-4 w-4 text-amber-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Restore Database</h2>
                  <p className="text-xs text-slate-500">
                    Validates the backup file and creates an automatic pre-restore safety backup first.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-md border border-slate-200 p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">Restore from JSON (.json)</div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Validates schema, dates, and domain uniqueness before replacing data.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => jsonInputRef.current?.click()}
                    className="rounded-md border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 shrink-0"
                  >
                    Select JSON...
                  </button>
                </div>

                <div className="rounded-md border border-slate-200 p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">Restore from SQLite (.db)</div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Verifies table integrity and safely swaps the local database file.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sqliteInputRef.current?.click()}
                    className="rounded-md border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 shrink-0"
                  >
                    Select SQLite...
                  </button>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 flex items-start gap-2">
                <Database className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Live database location:{' '}
                  <span className="font-mono text-[11px] text-slate-800 break-all">
                    {appInfo?.dbPath}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Activity History</h2>
            <p className="text-xs text-slate-500">
              Chronological record of website additions, updates, imports, deletions, and backups.
            </p>
          </div>
          {activityLogs.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              No activity recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[62vh]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Action</th>
                    <th className="px-4 py-2.5 font-semibold">Domain</th>
                    <th className="px-4 py-2.5 font-semibold">Details</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Date & Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activityLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 text-slate-800 whitespace-nowrap">
                        {log.domain_name || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{log.details || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500 text-right whitespace-nowrap">
                        {formatTimestamp(log.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(restoreCandidate)}
        title="Confirm Database Restore"
        message="Restoring this backup will replace your current database records. A safety backup of your current data will be saved automatically before restoring."
        variant="warning"
        confirmLabel="Restore Backup"
        loading={busy}
        details={
          restoreCandidate
            ? [
                {
                  label: 'Backup Type',
                  value: restoreCandidate.type === 'json' ? 'JSON Backup' : 'SQLite Database',
                },
                { label: 'File Name', value: restoreCandidate.fileName },
                { label: 'Records in Backup', value: String(restoreCandidate.recordCount) },
                ...(restoreCandidate.exportedAt
                  ? [{ label: 'Exported At', value: formatTimestamp(restoreCandidate.exportedAt) }]
                  : []),
              ]
            : []
        }
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreCandidate(null)}
      />
    </div>
  );
}
