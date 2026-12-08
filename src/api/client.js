async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

async function downloadFile(url, bodyObj, fallbackFilename) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj || {}),
  });

  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    const errData = contentType.includes('application/json') ? await res.json() : null;
    throw new Error(errData?.error || `Download failed (${res.status})`);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match ? match[1] : fallbackFilename;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);

  return { filename };
}

export const apiClient = {
  getAppInfo: () => requestJson('/api/app/info'),

  openExternalUrl: (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== 'string') return;
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
      }
    } catch {
      // Ignore invalid URL
    }
  },

  // Sites CRUD
  listSites: () => requestJson('/api/sites'),
  getSite: (id) => requestJson(`/api/sites/${id}`),
  createSite: (payload) =>
    requestJson('/api/sites', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSite: (id, payload) =>
    requestJson(`/api/sites/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  markSiteDeleted: (id) =>
    requestJson(`/api/sites/${id}/mark-deleted`, {
      method: 'POST',
    }),
  deleteSiteRecord: (id) =>
    requestJson(`/api/sites/${id}`, {
      method: 'DELETE',
    }),

  // Dashboard & Tracker
  getDashboardData: () => requestJson('/api/dashboard'),
  getTrackerData: () => requestJson('/api/tracker'),

  // Excel Import & Export
  uploadAndParseExcel: async (file) => {
    const buffer = await file.arrayBuffer();
    const res = await fetch('/api/excel/parse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name),
      },
      body: buffer,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to parse Excel file.');
    return data;
  },
  analyzeExcelImport: (params) =>
    requestJson('/api/excel/analyze', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  commitExcelImport: (params) =>
    requestJson('/api/excel/commit', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  exportSitesToExcel: (params) =>
    downloadFile('/api/excel/export', params, 'site-offboarding.xlsx'),

  // Backup & Restore
  downloadJsonBackup: () =>
    downloadFile('/api/backup/export-json', {}, 'offboarding-backup.json'),
  downloadSqliteBackup: () =>
    downloadFile('/api/backup/export-sqlite', {}, 'offboarding-backup.db'),
  inspectJsonBackupFile: async (file) => {
    const buffer = await file.arrayBuffer();
    const res = await fetch('/api/backup/inspect-json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name),
      },
      body: buffer,
    });
    return res.json();
  },
  restoreJsonBackup: (restoreToken) =>
    requestJson('/api/backup/restore-json', {
      method: 'POST',
      body: JSON.stringify({ restoreToken }),
    }),
  inspectSqliteBackupFile: async (file) => {
    const buffer = await file.arrayBuffer();
    const res = await fetch('/api/backup/inspect-sqlite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name),
      },
      body: buffer,
    });
    return res.json();
  },
  restoreSqliteBackup: (restoreToken) =>
    requestJson('/api/backup/restore-sqlite', {
      method: 'POST',
      body: JSON.stringify({ restoreToken }),
    }),

  // Activity Logs & Settings
  listActivityLogs: (limit = 200) => requestJson(`/api/logs?limit=${limit}`),
  getSettings: () => requestJson('/api/settings'),
  updateSettings: (updates) =>
    requestJson('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),
};
