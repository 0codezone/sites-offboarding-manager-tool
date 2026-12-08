'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { SiteDatabase } = require('./core/database.cjs');
const { getLocalTodayISO } = require('./core/dates.cjs');
const {
  analyzeImportRows,
  buildSitesExportBuffer,
  readWorkbookSheets,
} = require('./core/excel.cjs');

const APP_VERSION = require('../package.json').version || '1.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function timestampForFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function readRawBody(req, maxBytes = 50 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload exceeds maximum allowed size (50 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const buf = await readRawBody(req);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid JSON request body.');
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function sendDownload(res, buffer, filename, contentType) {
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': buffer.length,
    'Cache-Control': 'no-store',
  });
  res.end(buffer);
}

function createServerApp({
  dataDir = process.env.OFFBOARDING_DATA_DIR || path.join(os.homedir(), '.site-offboarding-manager'),
  distDir = path.join(__dirname, '..', 'dist'),
} = {}) {
  ensureDir(dataDir);
  const dbPath = path.join(dataDir, 'offboarding.db');
  const defaultBackupsDir = path.join(dataDir, 'backups');
  const stagingDir = path.join(dataDir, '.staging');
  ensureDir(defaultBackupsDir);
  ensureDir(stagingDir);

  let siteDb = new SiteDatabase(dbPath);
  const importSessions = new Map();
  const restoreSessions = new Map();

  function getBackupDir() {
    const settings = siteDb.getSettings();
    const customDir = settings.default_backup_dir && settings.default_backup_dir.trim();
    const dir = customDir && fs.existsSync(customDir) ? customDir : defaultBackupsDir;
    ensureDir(dir);
    return dir;
  }

  function createSafetySqliteBackup(prefix = 'pre-restore') {
    ensureDir(defaultBackupsDir);
    const target = path.join(defaultBackupsDir, `${prefix}-${timestampForFilename()}.db`);
    const escaped = target.replace(/'/g, "''");
    siteDb.db.exec(`VACUUM INTO '${escaped}'`);
    return target;
  }

  async function handleApi(req, res, urlObj) {
    const method = req.method || 'GET';
    const pathname = urlObj.pathname;

    // App info
    if (method === 'GET' && pathname === '/api/app/info') {
      return sendJson(res, 200, {
        appVersion: APP_VERSION,
        userDataPath: dataDir,
        dbPath,
        backupsDir: getBackupDir(),
        defaultBackupsDir,
        todayISO: getLocalTodayISO(),
      });
    }

    // Dashboard & Tracker
    if (method === 'GET' && pathname === '/api/dashboard') {
      return sendJson(res, 200, siteDb.getDashboardData(getLocalTodayISO()));
    }

    if (method === 'GET' && pathname === '/api/tracker') {
      return sendJson(res, 200, siteDb.getTrackerData(getLocalTodayISO()));
    }

    // Sites CRUD
    if (method === 'GET' && pathname === '/api/sites') {
      return sendJson(res, 200, siteDb.listSites(getLocalTodayISO()));
    }

    if (method === 'POST' && pathname === '/api/sites') {
      const body = await readJsonBody(req);
      try {
        const created = siteDb.createSite(body, getLocalTodayISO());
        return sendJson(res, 201, created);
      } catch (err) {
        throw new HttpError(400, err.message);
      }
    }

    let match = /^\/api\/sites\/(\d+)$/.exec(pathname);
    if (match) {
      const id = Number(match[1]);
      if (method === 'GET') {
        const site = siteDb.getSiteById(id, getLocalTodayISO());
        if (!site) throw new HttpError(404, 'Website record not found.');
        return sendJson(res, 200, site);
      }
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        try {
          const updated = siteDb.updateSite(id, body, getLocalTodayISO());
          return sendJson(res, 200, updated);
        } catch (err) {
          throw new HttpError(400, err.message);
        }
      }
      if (method === 'DELETE') {
        try {
          const result = siteDb.deleteSiteRecord(id);
          return sendJson(res, 200, result);
        } catch (err) {
          throw new HttpError(404, err.message);
        }
      }
    }

    match = /^\/api\/sites\/(\d+)\/mark-deleted$/.exec(pathname);
    if (match && method === 'POST') {
      const id = Number(match[1]);
      try {
        const updated = siteDb.markSiteAsDeleted(id, getLocalTodayISO());
        return sendJson(res, 200, updated);
      } catch (err) {
        throw new HttpError(400, err.message);
      }
    }

    // Excel Import & Export
    if (method === 'POST' && pathname === '/api/excel/parse') {
      const buffer = await readRawBody(req);
      if (buffer.length === 0) {
        throw new HttpError(400, 'Uploaded Excel file is empty.');
      }
      const rawName = req.headers['x-file-name'];
      const fileName = rawName ? decodeURIComponent(String(rawName)) : 'import.xlsx';

      let parsed;
      try {
        parsed = readWorkbookSheets(buffer);
      } catch (err) {
        throw new HttpError(400, `Failed to parse Excel workbook: ${err.message}`);
      }

      if (!parsed.sheetNames || parsed.sheetNames.length === 0) {
        throw new HttpError(400, 'The uploaded workbook contains no worksheets.');
      }

      const sessionId = crypto.randomUUID();
      importSessions.set(sessionId, { fileName, parsed, createdAt: Date.now() });

      // Keep at most 10 recent import sessions in memory
      if (importSessions.size > 10) {
        const oldestKey = importSessions.keys().next().value;
        importSessions.delete(oldestKey);
      }

      const defaultSheet = parsed.sheetNames[0];
      return sendJson(res, 200, {
        sessionId,
        fileName,
        sheetNames: parsed.sheetNames,
        defaultSheet,
        sheetsMeta: Object.fromEntries(
          parsed.sheetNames.map((name) => [
            name,
            {
              sheetName: name,
              headers: parsed.sheets[name].headers,
              totalRows: parsed.sheets[name].totalRows,
              suggestedMapping: parsed.sheets[name].suggestedMapping,
              unmappedHeaders: parsed.sheets[name].unmappedHeaders,
            },
          ])
        ),
      });
    }

    if (method === 'POST' && pathname === '/api/excel/analyze') {
      const { sessionId, sheetName, columnMapping, importMode, appendUnmappedToNotes } =
        await readJsonBody(req);
      const session = importSessions.get(sessionId);
      if (!session) {
        throw new HttpError(400, 'Excel upload session expired or not found. Please select the file again.');
      }
      const sheet = session.parsed.sheets[sheetName];
      if (!sheet) {
        throw new HttpError(400, 'Selected worksheet was not found.');
      }

      const existingDomainsSet = siteDb.getExistingNormalizedDomains();
      const analysis = analyzeImportRows({
        rows: sheet.rows,
        headers: sheet.headers,
        columnMapping: columnMapping || sheet.suggestedMapping,
        existingDomainsSet,
        importMode: importMode || 'add_only',
        appendUnmappedToNotes: Boolean(appendUnmappedToNotes),
        todayISO: getLocalTodayISO(),
      });
      return sendJson(res, 200, analysis);
    }

    if (method === 'POST' && pathname === '/api/excel/commit') {
      const { sessionId, sheetName, columnMapping, importMode, appendUnmappedToNotes } =
        await readJsonBody(req);
      const session = importSessions.get(sessionId);
      if (!session) {
        throw new HttpError(400, 'Excel upload session expired or not found. Please select the file again.');
      }
      const sheet = session.parsed.sheets[sheetName];
      if (!sheet) {
        throw new HttpError(400, 'Selected worksheet was not found.');
      }

      const existingDomainsSet = siteDb.getExistingNormalizedDomains();
      const analysis = analyzeImportRows({
        rows: sheet.rows,
        headers: sheet.headers,
        columnMapping: columnMapping || sheet.suggestedMapping,
        existingDomainsSet,
        importMode: importMode || 'add_only',
        appendUnmappedToNotes: Boolean(appendUnmappedToNotes),
        todayISO: getLocalTodayISO(),
      });

      const outcome = siteDb.importSitesBatch(analysis.rows, {
        importMode: importMode || 'add_only',
        fileName: session.fileName,
        todayISO: getLocalTodayISO(),
      });
      importSessions.delete(sessionId);

      return sendJson(res, 200, {
        ...outcome,
        summary: analysis.summary,
        unmappedHeaders: analysis.unmappedHeaders,
      });
    }

    if (method === 'POST' && pathname === '/api/excel/export') {
      const { scope = 'all', filteredIds = [] } = await readJsonBody(req);
      const allSites = siteDb.listSites(getLocalTodayISO());
      let exportList = allSites;
      let fileSuffix = 'all';

      if (scope === 'filtered') {
        const idSet = new Set(Array.isArray(filteredIds) ? filteredIds.map(Number) : []);
        exportList = allSites.filter((s) => idSet.has(s.id));
        fileSuffix = 'filtered';
      } else if (scope === 'pending_deletion') {
        exportList = allSites.filter((s) => !s.is_deleted);
        fileSuffix = 'pending-deletion';
      } else if (scope === 'deleted') {
        exportList = allSites.filter((s) => s.is_deleted);
        fileSuffix = 'deleted';
      }

      const settings = siteDb.getSettings();
      const buffer = buildSitesExportBuffer(exportList, settings.date_format || 'DD MMM YYYY');
      const fileName = `site-offboarding-${fileSuffix}-${getLocalTodayISO()}.xlsx`;

      siteDb.addActivityLog(
        'Excel Exported',
        '',
        `Exported ${exportList.length} record(s) [${scope}] as ${fileName}`
      );

      return sendDownload(
        res,
        buffer,
        fileName,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
    }

    // Backup & Restore
    if (method === 'POST' && pathname === '/api/backup/export-json') {
      const backupObj = siteDb.exportJsonBackup(APP_VERSION);
      const backupDir = getBackupDir();
      const fileName = `offboarding-backup-${timestampForFilename()}.json`;
      const savedPath = path.join(backupDir, fileName);
      const jsonText = JSON.stringify(backupObj, null, 2);

      fs.writeFileSync(savedPath, jsonText, 'utf8');
      const now = new Date().toISOString();
      siteDb.updateSettings(
        {
          last_backup_at: now,
          last_backup_path: savedPath,
          last_backup_type: 'JSON',
        },
        false
      );
      siteDb.addActivityLog(
        'Backup Created',
        '',
        `JSON backup (${backupObj.recordCount} sites) saved to ${savedPath}`
      );

      return sendDownload(
        res,
        Buffer.from(jsonText, 'utf8'),
        fileName,
        'application/json; charset=utf-8'
      );
    }

    if (method === 'POST' && pathname === '/api/backup/export-sqlite') {
      const backupDir = getBackupDir();
      const fileName = `offboarding-backup-${timestampForFilename()}.db`;
      const savedPath = path.join(backupDir, fileName);
      if (fs.existsSync(savedPath)) fs.unlinkSync(savedPath);

      const escaped = savedPath.replace(/'/g, "''");
      siteDb.db.exec(`VACUUM INTO '${escaped}'`);

      const count = siteDb.listSites(getLocalTodayISO()).length;
      const now = new Date().toISOString();
      siteDb.updateSettings(
        {
          last_backup_at: now,
          last_backup_path: savedPath,
          last_backup_type: 'SQLite',
        },
        false
      );
      siteDb.addActivityLog(
        'Backup Created',
        '',
        `SQLite backup (${count} sites) saved to ${savedPath}`
      );

      const buffer = fs.readFileSync(savedPath);
      return sendDownload(res, buffer, fileName, 'application/octet-stream');
    }

    if (method === 'POST' && pathname === '/api/backup/inspect-json') {
      const rawBuf = await readRawBody(req);
      const rawName = req.headers['x-file-name'];
      const fileName = rawName ? decodeURIComponent(String(rawName)) : 'backup.json';

      let parsed;
      try {
        parsed = JSON.parse(rawBuf.toString('utf8'));
      } catch {
        return sendJson(res, 200, { valid: false, error: 'Selected file is not valid JSON.' });
      }

      const validation = siteDb.validateJsonBackup(parsed);
      if (!validation.valid) {
        return sendJson(res, 200, { valid: false, error: validation.error });
      }

      const restoreToken = crypto.randomUUID();
      restoreSessions.set(restoreToken, { type: 'json', fileName, parsed });
      return sendJson(res, 200, {
        valid: true,
        restoreToken,
        fileName,
        recordCount: validation.recordCount,
        exportedAt: validation.exportedAt,
      });
    }

    if (method === 'POST' && pathname === '/api/backup/restore-json') {
      const { restoreToken } = await readJsonBody(req);
      const session = restoreSessions.get(restoreToken);
      if (!session || session.type !== 'json') {
        throw new HttpError(400, 'Restore session expired. Please re-select the JSON backup file.');
      }

      const safetyBackupPath = createSafetySqliteBackup('pre-restore');
      const result = siteDb.restoreFromJsonBackup(session.parsed, getLocalTodayISO());
      restoreSessions.delete(restoreToken);

      return sendJson(res, 200, {
        ...result,
        safetyBackupPath,
      });
    }

    if (method === 'POST' && pathname === '/api/backup/inspect-sqlite') {
      const rawBuf = await readRawBody(req);
      if (rawBuf.length === 0) {
        return sendJson(res, 200, { valid: false, error: 'Uploaded SQLite file is empty.' });
      }
      const rawName = req.headers['x-file-name'];
      const fileName = rawName ? decodeURIComponent(String(rawName)) : 'backup.db';
      const restoreToken = crypto.randomUUID();
      const stagedPath = path.join(stagingDir, `${restoreToken}.db`);
      fs.writeFileSync(stagedPath, rawBuf);

      let inspectDb = null;
      try {
        inspectDb = new DatabaseSync(stagedPath, { readOnly: true });
        const tables = inspectDb
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sites'")
          .all();
        if (tables.length === 0) {
          fs.unlinkSync(stagedPath);
          return sendJson(res, 200, {
            valid: false,
            error: 'Selected SQLite file does not contain a "sites" table.',
          });
        }
        const cols = inspectDb.prepare('PRAGMA table_info(sites)').all().map((c) => c.name);
        if (!cols.includes('domain_name') || !cols.includes('offboarding_creation_date')) {
          fs.unlinkSync(stagedPath);
          return sendJson(res, 200, {
            valid: false,
            error: 'Selected SQLite file is missing required columns.',
          });
        }
        const countRow = inspectDb.prepare('SELECT COUNT(*) as cnt FROM sites').get();
        restoreSessions.set(restoreToken, { type: 'sqlite', fileName, stagedPath });
        return sendJson(res, 200, {
          valid: true,
          restoreToken,
          fileName,
          recordCount: Number(countRow.cnt || 0),
        });
      } catch (err) {
        if (fs.existsSync(stagedPath)) fs.unlinkSync(stagedPath);
        return sendJson(res, 200, {
          valid: false,
          error: `Could not read SQLite backup: ${err.message}`,
        });
      } finally {
        if (inspectDb) {
          try {
            inspectDb.close();
          } catch {
            // ignore
          }
        }
      }
    }

    if (method === 'POST' && pathname === '/api/backup/restore-sqlite') {
      const { restoreToken } = await readJsonBody(req);
      const session = restoreSessions.get(restoreToken);
      if (!session || session.type !== 'sqlite' || !fs.existsSync(session.stagedPath)) {
        throw new HttpError(400, 'Restore session expired. Please re-select the SQLite backup file.');
      }

      const inspectDb = new DatabaseSync(session.stagedPath, { readOnly: true });
      let count = 0;
      try {
        count = Number(inspectDb.prepare('SELECT COUNT(*) as cnt FROM sites').get().cnt || 0);
      } finally {
        inspectDb.close();
      }

      const safetyBackupPath = createSafetySqliteBackup('pre-restore');
      siteDb.close();

      try {
        for (const suffix of ['-wal', '-shm']) {
          if (fs.existsSync(dbPath + suffix)) {
            fs.unlinkSync(dbPath + suffix);
          }
        }
        fs.copyFileSync(session.stagedPath, dbPath);
        siteDb = new SiteDatabase(dbPath);
        siteDb.addActivityLog(
          'Database Restored',
          '',
          `Restored SQLite database (${count} site record(s)) from ${session.fileName}`
        );
        return sendJson(res, 200, {
          restoredCount: count,
          safetyBackupPath,
        });
      } catch (err) {
        if (fs.existsSync(safetyBackupPath)) {
          fs.copyFileSync(safetyBackupPath, dbPath);
        }
        siteDb = new SiteDatabase(dbPath);
        throw err;
      } finally {
        restoreSessions.delete(restoreToken);
        if (fs.existsSync(session.stagedPath)) {
          fs.unlinkSync(session.stagedPath);
        }
      }
    }

    // Activity Logs & Settings
    if (method === 'GET' && pathname === '/api/logs') {
      const limit = Number(urlObj.searchParams.get('limit') || '200');
      return sendJson(res, 200, siteDb.listActivityLogs(limit));
    }

    if (method === 'GET' && pathname === '/api/settings') {
      return sendJson(res, 200, siteDb.getSettings());
    }

    if (method === 'PUT' && pathname === '/api/settings') {
      const updates = await readJsonBody(req);
      if (updates.default_backup_dir && updates.default_backup_dir.trim()) {
        ensureDir(updates.default_backup_dir.trim());
      }
      return sendJson(res, 200, siteDb.updateSettings(updates, true));
    }

    throw new HttpError(404, `Unknown API route: ${method} ${pathname}`);
  }

  function serveStatic(req, res, urlObj) {
    if (!fs.existsSync(distDir)) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Site Offboarding Manager API server is running. Start Vite dev server or run "npm run build" to serve the UI.');
      return;
    }

    let reqPath = decodeURIComponent(urlObj.pathname);
    if (reqPath === '/') reqPath = '/index.html';
    const candidate = path.normalize(path.join(distDir, reqPath));

    // Prevent directory traversal outside distDir
    if (!candidate.startsWith(path.resolve(distDir))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    let fileToServe = candidate;
    if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
      fileToServe = path.join(distDir, 'index.html');
    }

    const ext = path.extname(fileToServe).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(fileToServe).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
      if (urlObj.pathname.startsWith('/api/')) {
        await handleApi(req, res, urlObj);
      } else {
        serveStatic(req, res, urlObj);
      }
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });

  return {
    server,
    getSiteDb: () => siteDb,
    close() {
      return new Promise((resolve) => {
        server.close(() => {
          if (siteDb) {
            siteDb.close();
            siteDb = null;
          }
          resolve();
        });
      });
    },
  };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '127.0.0.1';
  const appInstance = createServerApp();

  appInstance.server.listen(port, host, () => {
    const url = `http://${host}:${port}`;
    console.log(`Site Offboarding Manager server running at ${url}`);
    console.log(`SQLite database: ${appInstance.getSiteDb().dbPath}`);
  });

  const shutdown = async () => {
    await appInstance.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createServerApp };
