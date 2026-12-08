import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');
const {
  calculateDeletionDueDate,
  computeNinetyDayFields,
  parseFlexibleDate,
} = require('../server/core/dates.cjs');
const { normalizeDomain, validateSitePayload } = require('../server/core/domain.cjs');
const {
  readWorkbookSheets,
  analyzeImportRows,
  buildSitesExportBuffer,
} = require('../server/core/excel.cjs');
const { SiteDatabase } = require('../server/core/database.cjs');
const { createServerApp } = require('../server/index.cjs');

describe('90-day calendar-day date calculations & status', () => {
  it('calculates exact 90 calendar days (2026-12-01 -> 2027-03-01)', () => {
    assert.equal(calculateDeletionDueDate('2026-12-01'), '2027-03-01');
  });

  it('handles leap year calendar arithmetic accurately (2024-01-01 -> 2024-03-31)', () => {
    assert.equal(calculateDeletionDueDate('2024-01-01'), '2024-03-31');
  });

  it('computes Monitoring (> 15 days), Upcoming Deletion (1..15), Deletion Due (0), Overdue (< 0), and Deleted', () => {
    const base = { offboarding_creation_date: '2026-12-01', is_deleted: false };

    const monitoring = computeNinetyDayFields(base, '2027-02-13');
    assert.equal(monitoring.days_remaining, 16);
    assert.equal(monitoring.ninety_days_status, 'Monitoring');

    const upcoming15 = computeNinetyDayFields(base, '2027-02-14');
    assert.equal(upcoming15.days_remaining, 15);
    assert.equal(upcoming15.ninety_days_status, 'Upcoming Deletion');

    const upcoming1 = computeNinetyDayFields(base, '2027-02-28');
    assert.equal(upcoming1.days_remaining, 1);
    assert.equal(upcoming1.ninety_days_status, 'Upcoming Deletion');

    const dueToday = computeNinetyDayFields(base, '2027-03-01');
    assert.equal(dueToday.days_remaining, 0);
    assert.equal(dueToday.ninety_days_status, 'Deletion Due');

    const overdue = computeNinetyDayFields(base, '2027-03-05');
    assert.equal(overdue.days_remaining, -4);
    assert.equal(overdue.ninety_days_status, 'Overdue');

    const deleted = computeNinetyDayFields({ ...base, is_deleted: true }, '2027-03-05');
    assert.equal(deleted.ninety_days_status, 'Deleted');
  });

  it('parses flexible date strings and Excel serial numbers cleanly', () => {
    assert.equal(parseFlexibleDate('2026-12-01'), '2026-12-01');
    assert.equal(parseFlexibleDate('01 Dec 2026'), '2026-12-01');
    assert.equal(parseFlexibleDate('25/12/2026'), '2026-12-25');
    assert.equal(parseFlexibleDate(46357), '2026-12-01');
  });
});

describe('Domain normalization & validation', () => {
  it('normalizes whitespace, case, trailing dots, and URL inputs', () => {
    assert.equal(normalizeDomain('  EXAMPLE.COM. '), 'example.com');
    assert.equal(normalizeDomain('https://Sub.Example.COM./path?a=1'), 'sub.example.com');
  });

  it('rejects missing domain or creation date', () => {
    const res = validateSitePayload({ domain_name: '', offboarding_creation_date: '' });
    assert.equal(res.valid, false);
    assert.equal(res.errors.length, 2);
  });
});

describe('SQLite Database CRUD, 90-day lifecycle, persistence & backup/restore', () => {
  let tmpDir;
  let dbPath;
  let db;

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'offboarding-test-'));
    dbPath = path.join(tmpDir, 'offboarding.db');
    db = new SiteDatabase(dbPath);
  });

  after(() => {
    if (db) db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates, updates, marks as deleted, retains record, and persists across reopen', () => {
    const created = db.createSite(
      {
        domain_name: '  ClientSite.COM. ',
        live_site_url: 'https://clientsite.com',
        ticket: 'JIRA-101',
        offboarding_creation_date: '2026-12-01',
        cloudflare_plan: 'Pro',
        cloudflare_zone: 'Active',
        route53: 'Removed',
        in_monitoring: 'Yes',
      },
      '2026-12-08'
    );

    assert.equal(created.domain_name, 'clientsite.com');
    assert.equal(created.deletion_due_date, '2027-03-01');
    assert.equal(created.ninety_days_status, 'Monitoring');

    assert.throws(
      () =>
        db.createSite({
          domain_name: 'CLIENTSITE.com',
          offboarding_creation_date: '2026-12-05',
        }),
      /already exists/
    );

    const updated = db.updateSite(
      created.id,
      {
        ...created,
        offboarding_creation_date: '2026-09-09',
        ticket: 'JIRA-101-REV',
      },
      '2026-12-08'
    );
    assert.equal(updated.deletion_due_date, '2026-12-08');
    assert.equal(updated.ninety_days_status, 'Deletion Due');
    assert.equal(updated.ticket, 'JIRA-101-REV');

    const deleted = db.markSiteAsDeleted(created.id, '2026-12-08');
    assert.equal(deleted.is_deleted, true);
    assert.equal(deleted.actual_deletion_date, '2026-12-08');
    assert.equal(deleted.ninety_days_status, 'Deleted');

    db.close();
    db = new SiteDatabase(dbPath);
    const reloaded = db.getSiteById(created.id, '2026-12-08');
    assert.equal(reloaded.domain_name, 'clientsite.com');
    assert.equal(reloaded.is_deleted, true);
    assert.equal(reloaded.actual_deletion_date, '2026-12-08');
  });

  it('imports Excel with duplicate detection, unmapped columns, upsert, and exports back to Excel', () => {
    const rows = [
      {
        'Domain Name': 'newdomain.org',
        'Ticket Number': 'INC-200',
        'Offboarding Creation Date': '2026-11-01',
        'CF Plan': 'Business',
        'Owner Team': 'Platform',
      },
      {
        'Domain Name': 'clientsite.com',
        'Ticket Number': 'JIRA-101-EXCEL',
        'Offboarding Creation Date': '2026-10-01',
        'CF Plan': 'Enterprise',
        'Owner Team': 'WebOps',
      },
      {
        'Domain Name': '',
        'Ticket Number': 'INC-BAD',
        'Offboarding Creation Date': '2026-10-01',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Offboarding');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const parsed = readWorkbookSheets(buffer);
    assert.deepEqual(parsed.sheetNames, ['Offboarding']);
    const sheet = parsed.sheets.Offboarding;
    assert.deepEqual(sheet.unmappedHeaders, ['Owner Team']);

    const addOnlyAnalysis = analyzeImportRows({
      rows: sheet.rows,
      headers: sheet.headers,
      columnMapping: sheet.suggestedMapping,
      existingDomainsSet: db.getExistingNormalizedDomains(),
      importMode: 'add_only',
      appendUnmappedToNotes: true,
      todayISO: '2026-12-08',
    });
    assert.equal(addOnlyAnalysis.summary.newCount, 1);
    assert.equal(addOnlyAnalysis.summary.existingCount, 1);
    assert.equal(addOnlyAnalysis.summary.invalidCount, 1);
    assert.match(addOnlyAnalysis.rows[0].data.notes, /Owner Team: Platform/);

    const upsertAnalysis = analyzeImportRows({
      rows: sheet.rows,
      headers: sheet.headers,
      columnMapping: sheet.suggestedMapping,
      existingDomainsSet: db.getExistingNormalizedDomains(),
      importMode: 'upsert',
      appendUnmappedToNotes: true,
      todayISO: '2026-12-08',
    });
    assert.equal(upsertAnalysis.summary.newCount, 1);
    assert.equal(upsertAnalysis.summary.toUpdateCount, 1);

    const importResult = db.importSitesBatch(upsertAnalysis.rows, {
      importMode: 'upsert',
      fileName: 'test.xlsx',
      todayISO: '2026-12-08',
    });
    assert.equal(importResult.inserted, 1);
    assert.equal(importResult.updated, 1);
    assert.equal(importResult.skipped, 1);

    const exportBuffer = buildSitesExportBuffer(db.listSites('2026-12-08'), 'YYYY-MM-DD');
    const exportedWb = XLSX.read(exportBuffer, { type: 'buffer' });
    const exportedRows = XLSX.utils.sheet_to_json(exportedWb.Sheets['Offboarding Sites']);
    assert.equal(exportedRows.length, 2);
    assert.ok(exportedRows.some((r) => r['Domain Name'] === 'newdomain.org'));
  });

  it('creates JSON backup, deletes a record, and restores JSON backup cleanly', () => {
    const backup = db.exportJsonBackup('1.0.0');
    assert.equal(backup.recordCount, 2);

    const sites = db.listSites('2026-12-08');
    db.deleteSiteRecord(sites[0].id);
    assert.equal(db.listSites('2026-12-08').length, 1);

    const restored = db.restoreFromJsonBackup(backup, '2026-12-08');
    assert.equal(restored.restoredCount, 2);
    assert.equal(db.listSites('2026-12-08').length, 2);
  });
});

describe('Local HTTP Web Server API integration', () => {
  let tmpDir;
  let serverApp;
  let baseUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'offboarding-http-'));
    serverApp = createServerApp({
      dataDir: tmpDir,
      distDir: path.join(process.cwd(), 'dist'),
    });
    await new Promise((resolve) => {
      serverApp.server.listen(0, '127.0.0.1', () => {
        const addr = serverApp.server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (serverApp) await serverApp.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('handles CRUD, Excel import/export, and JSON backup/restore over HTTP', async () => {
    // 1. Create site
    const createRes = await fetch(`${baseUrl}/api/sites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain_name: 'web-app-test.com',
        ticket: 'WEB-42',
        offboarding_creation_date: '2026-12-01',
        cloudflare_plan: 'Pro',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.deletion_due_date, '2027-03-01');

    // 2. Dashboard reflects live DB count
    const dashRes = await fetch(`${baseUrl}/api/dashboard`);
    const dash = await dashRes.json();
    assert.equal(dash.summary.totalWebsites, 1);

    // 3. Export JSON backup download
    const jsonBackupRes = await fetch(`${baseUrl}/api/backup/export-json`, { method: 'POST' });
    assert.equal(jsonBackupRes.status, 200);
    const backupText = await jsonBackupRes.text();
    const backupObj = JSON.parse(backupText);
    assert.equal(backupObj.recordCount, 1);

    // 4. Mark deleted & verify tracker
    const markRes = await fetch(`${baseUrl}/api/sites/${created.id}/mark-deleted`, {
      method: 'POST',
    });
    assert.equal(markRes.status, 200);
    const marked = await markRes.json();
    assert.equal(marked.is_deleted, true);

    // 5. Export Excel binary
    const exportXlsxRes = await fetch(`${baseUrl}/api/excel/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'all' }),
    });
    assert.equal(exportXlsxRes.status, 200);
    const xlsxBuf = Buffer.from(await exportXlsxRes.arrayBuffer());
    const wb = XLSX.read(xlsxBuf, { type: 'buffer' });
    assert.ok(wb.SheetNames.includes('Offboarding Sites'));

    // 6. Inspect & restore JSON backup (restores back to pre-deleted state)
    const inspectRes = await fetch(`${baseUrl}/api/backup/inspect-json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'x-file-name': 'b.json' },
      body: backupText,
    });
    const inspected = await inspectRes.json();
    assert.equal(inspected.valid, true);
    assert.equal(inspected.recordCount, 1);

    const restoreRes = await fetch(`${baseUrl}/api/backup/restore-json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ restoreToken: inspected.restoreToken }),
    });
    assert.equal(restoreRes.status, 200);
    const restored = await restoreRes.json();
    assert.equal(restored.restoredCount, 1);
    assert.equal(restored.sites[0].is_deleted, false);
  });
});
