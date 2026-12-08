'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const {
  calculateDeletionDueDate,
  computeNinetyDayFields,
  getLocalTodayISO,
  isoDateToUtcMs,
  parseFlexibleDate,
} = require('./dates.cjs');
const {
  cleanText,
  normalizeDomain,
  normalizeEnumValue,
  validateSitePayload,
} = require('./domain.cjs');

const DEFAULT_SETTINGS = {
  app_name: 'Site Offboarding Manager',
  date_format: 'DD MMM YYYY',
  default_page_size: '25',
  reminders_enabled: 'true',
  desktop_notifications_enabled: 'true',
  upcoming_window_days: '15',
  default_backup_dir: '',
  last_backup_at: '',
  last_backup_path: '',
  last_backup_type: '',
};

const MIGRATIONS = [
  {
    version: 1,
    name: '001_initial_schema',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS sites (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          domain_name TEXT NOT NULL,
          normalized_domain TEXT NOT NULL UNIQUE,
          live_site_url TEXT NOT NULL DEFAULT '',
          prod_url TEXT NOT NULL DEFAULT '',
          stage_url TEXT NOT NULL DEFAULT '',
          ticket TEXT NOT NULL DEFAULT '',
          offboarding_creation_date TEXT NOT NULL,
          current_pointing_to_idx TEXT NOT NULL DEFAULT 'Unknown',
          cloudflare_plan TEXT NOT NULL DEFAULT 'N/A',
          cloudflare_zone TEXT NOT NULL DEFAULT 'N/A',
          cloudflare_dns TEXT NOT NULL DEFAULT 'N/A',
          route53 TEXT NOT NULL DEFAULT 'N/A',
          in_monitoring TEXT NOT NULL DEFAULT 'Yes',
          cloudflare_dns_backup TEXT NOT NULL DEFAULT 'Pending',
          notes TEXT NOT NULL DEFAULT '',
          deletion_due_date TEXT NOT NULL,
          is_deleted INTEGER NOT NULL DEFAULT 0,
          actual_deletion_date TEXT DEFAULT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_sites_deletion_due_date ON sites(deletion_due_date);
        CREATE INDEX IF NOT EXISTS idx_sites_is_deleted ON sites(is_deleted);
        CREATE INDEX IF NOT EXISTS idx_sites_ticket ON sites(ticket);

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS activity_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          action TEXT NOT NULL,
          domain_name TEXT NOT NULL DEFAULT '',
          details TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);
      `);
    },
  },
];

function nowIso() {
  return new Date().toISOString();
}

function toPlain(row) {
  return row ? { ...row } : null;
}

class SiteDatabase {
  constructor(dbPath) {
    this.dbPath = dbPath;
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.runMigrations();
    this.seedDefaultSettings();
  }

  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  inTransaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Ignore rollback error if transaction already closed
      }
      throw err;
    }
  }

  runMigrations() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db.prepare('SELECT version FROM schema_migrations').all();
    const appliedVersions = new Set(appliedRows.map((r) => Number(r.version)));

    for (const migration of MIGRATIONS) {
      if (!appliedVersions.has(migration.version)) {
        this.inTransaction(() => {
          migration.up(this.db);
          this.db
            .prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
            .run(migration.version, migration.name, nowIso());
        });
      }
    }
  }

  seedDefaultSettings() {
    const stmt = this.db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)'
    );
    const ts = nowIso();
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      stmt.run(key, String(value), ts);
    }
  }

  addActivityLog(action, domainName = '', details = '') {
    this.db
      .prepare(
        'INSERT INTO activity_logs (action, domain_name, details, created_at) VALUES (?, ?, ?, ?)'
      )
      .run(String(action), String(domainName || ''), String(details || ''), nowIso());
  }

  enrichSite(row, todayISO = getLocalTodayISO()) {
    if (!row) return null;
    const plain = toPlain(row);
    const computed = computeNinetyDayFields(plain, todayISO);
    return {
      ...plain,
      is_deleted: Boolean(plain.is_deleted),
      deletion_due_date: computed.deletion_due_date,
      days_remaining: computed.days_remaining,
      ninety_days_status: computed.ninety_days_status,
    };
  }

  listSites(todayISO = getLocalTodayISO()) {
    const rows = this.db
      .prepare('SELECT * FROM sites ORDER BY updated_at DESC, id DESC')
      .all();
    return rows.map((r) => this.enrichSite(r, todayISO));
  }

  getSiteById(id, todayISO = getLocalTodayISO()) {
    const row = this.db.prepare('SELECT * FROM sites WHERE id = ?').get(Number(id));
    return this.enrichSite(row, todayISO);
  }

  getExistingNormalizedDomains() {
    const rows = this.db.prepare('SELECT normalized_domain FROM sites').all();
    return new Set(rows.map((r) => r.normalized_domain));
  }

  createSite(payload, todayISO = getLocalTodayISO()) {
    const validation = validateSitePayload(payload);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    const { data } = validation;
    const duplicate = this.db
      .prepare('SELECT id, domain_name FROM sites WHERE normalized_domain = ?')
      .get(data.normalized_domain);
    if (duplicate) {
      throw new Error(`Domain "${data.normalized_domain}" already exists in the database.`);
    }

    const deletionDueDate = calculateDeletionDueDate(data.offboarding_creation_date);
    const ts = nowIso();

    const createdId = this.inTransaction(() => {
      const result = this.db
        .prepare(`
          INSERT INTO sites (
            domain_name, normalized_domain, live_site_url, prod_url, stage_url,
            ticket, offboarding_creation_date, current_pointing_to_idx,
            cloudflare_plan, cloudflare_zone, cloudflare_dns, route53,
            in_monitoring, cloudflare_dns_backup, notes,
            deletion_due_date, is_deleted, actual_deletion_date,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
        `)
        .run(
          data.domain_name,
          data.normalized_domain,
          data.live_site_url,
          data.prod_url,
          data.stage_url,
          data.ticket,
          data.offboarding_creation_date,
          data.current_pointing_to_idx,
          data.cloudflare_plan,
          data.cloudflare_zone,
          data.cloudflare_dns,
          data.route53,
          data.in_monitoring,
          data.cloudflare_dns_backup,
          data.notes,
          deletionDueDate,
          ts,
          ts
        );

      this.addActivityLog(
        'Site Added',
        data.domain_name,
        `Ticket: ${data.ticket || 'N/A'}, Due: ${deletionDueDate}`
      );
      return Number(result.lastInsertRowid);
    });

    return this.getSiteById(createdId, todayISO);
  }

  updateSite(id, payload, todayISO = getLocalTodayISO()) {
    const siteId = Number(id);
    const existing = this.db.prepare('SELECT * FROM sites WHERE id = ?').get(siteId);
    if (!existing) {
      throw new Error('Website record not found.');
    }

    const validation = validateSitePayload(payload);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    const { data } = validation;
    const duplicate = this.db
      .prepare('SELECT id FROM sites WHERE normalized_domain = ? AND id != ?')
      .get(data.normalized_domain, siteId);
    if (duplicate) {
      throw new Error(`Another record already uses domain "${data.normalized_domain}".`);
    }

    const deletionDueDate = calculateDeletionDueDate(data.offboarding_creation_date);
    const ts = nowIso();

    this.inTransaction(() => {
      this.db
        .prepare(`
          UPDATE sites SET
            domain_name = ?,
            normalized_domain = ?,
            live_site_url = ?,
            prod_url = ?,
            stage_url = ?,
            ticket = ?,
            offboarding_creation_date = ?,
            current_pointing_to_idx = ?,
            cloudflare_plan = ?,
            cloudflare_zone = ?,
            cloudflare_dns = ?,
            route53 = ?,
            in_monitoring = ?,
            cloudflare_dns_backup = ?,
            notes = ?,
            deletion_due_date = ?,
            updated_at = ?
          WHERE id = ?
        `)
        .run(
          data.domain_name,
          data.normalized_domain,
          data.live_site_url,
          data.prod_url,
          data.stage_url,
          data.ticket,
          data.offboarding_creation_date,
          data.current_pointing_to_idx,
          data.cloudflare_plan,
          data.cloudflare_zone,
          data.cloudflare_dns,
          data.route53,
          data.in_monitoring,
          data.cloudflare_dns_backup,
          data.notes,
          deletionDueDate,
          ts,
          siteId
        );

      this.addActivityLog(
        'Site Updated',
        data.domain_name,
        `Updated record (Deletion due: ${deletionDueDate})`
      );
    });

    return this.getSiteById(siteId, todayISO);
  }

  markSiteAsDeleted(id, todayISO = getLocalTodayISO()) {
    const siteId = Number(id);
    const existing = this.db.prepare('SELECT * FROM sites WHERE id = ?').get(siteId);
    if (!existing) {
      throw new Error('Website record not found.');
    }
    if (existing.is_deleted) {
      throw new Error(`"${existing.domain_name}" is already marked as deleted.`);
    }

    const ts = nowIso();
    this.inTransaction(() => {
      this.db
        .prepare(`
          UPDATE sites SET
            is_deleted = 1,
            actual_deletion_date = ?,
            updated_at = ?
          WHERE id = ?
        `)
        .run(todayISO, ts, siteId);

      this.addActivityLog(
        'Marked as Deleted',
        existing.domain_name,
        `Confirmed actual deletion on ${todayISO} (Ticket: ${existing.ticket || 'N/A'})`
      );
    });

    return this.getSiteById(siteId, todayISO);
  }

  deleteSiteRecord(id) {
    const siteId = Number(id);
    const existing = this.db.prepare('SELECT id, domain_name, ticket FROM sites WHERE id = ?').get(siteId);
    if (!existing) {
      throw new Error('Website record not found.');
    }

    this.inTransaction(() => {
      this.db.prepare('DELETE FROM sites WHERE id = ?').run(siteId);
      this.addActivityLog(
        'Record Deleted',
        existing.domain_name,
        `Removed record from local database (Ticket: ${existing.ticket || 'N/A'})`
      );
    });

    return { deleted: true, id: siteId, domain_name: existing.domain_name };
  }

  importSitesBatch(analyzedRows, { importMode = 'add_only', fileName = 'Excel Import', todayISO = getLocalTodayISO() } = {}) {
    const ts = nowIso();
    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    const insertStmt = this.db.prepare(`
      INSERT INTO sites (
        domain_name, normalized_domain, live_site_url, prod_url, stage_url,
        ticket, offboarding_creation_date, current_pointing_to_idx,
        cloudflare_plan, cloudflare_zone, cloudflare_dns, route53,
        in_monitoring, cloudflare_dns_backup, notes,
        deletion_due_date, is_deleted, actual_deletion_date,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
    `);

    const updateStmt = this.db.prepare(`
      UPDATE sites SET
        domain_name = ?,
        live_site_url = ?,
        prod_url = ?,
        stage_url = ?,
        ticket = ?,
        offboarding_creation_date = ?,
        current_pointing_to_idx = ?,
        cloudflare_plan = ?,
        cloudflare_zone = ?,
        cloudflare_dns = ?,
        route53 = ?,
        in_monitoring = ?,
        cloudflare_dns_backup = ?,
        notes = ?,
        deletion_due_date = ?,
        updated_at = ?
      WHERE normalized_domain = ?
    `);

    const existsStmt = this.db.prepare('SELECT id FROM sites WHERE normalized_domain = ?');

    this.inTransaction(() => {
      for (const row of analyzedRows) {
        if (!row.valid) {
          skipped += 1;
          continue;
        }
        const d = row.data;
        const dueDate = calculateDeletionDueDate(d.offboarding_creation_date);
        const existing = existsStmt.get(d.normalized_domain);

        if (row.action === 'insert' && !existing) {
          insertStmt.run(
            d.domain_name,
            d.normalized_domain,
            d.live_site_url,
            d.prod_url,
            d.stage_url,
            d.ticket,
            d.offboarding_creation_date,
            d.current_pointing_to_idx,
            d.cloudflare_plan,
            d.cloudflare_zone,
            d.cloudflare_dns,
            d.route53,
            d.in_monitoring,
            d.cloudflare_dns_backup,
            d.notes,
            dueDate,
            ts,
            ts
          );
          inserted += 1;
        } else if (row.action === 'update' && importMode === 'upsert' && existing) {
          updateStmt.run(
            d.domain_name,
            d.live_site_url,
            d.prod_url,
            d.stage_url,
            d.ticket,
            d.offboarding_creation_date,
            d.current_pointing_to_idx,
            d.cloudflare_plan,
            d.cloudflare_zone,
            d.cloudflare_dns,
            d.route53,
            d.in_monitoring,
            d.cloudflare_dns_backup,
            d.notes,
            dueDate,
            ts,
            d.normalized_domain
          );
          updated += 1;
        } else {
          skipped += 1;
        }
      }

      this.addActivityLog(
        'Excel Imported',
        '',
        `File: ${fileName} | Added: ${inserted}, Updated: ${updated}, Skipped: ${skipped}`
      );
    });

    return {
      inserted,
      updated,
      skipped,
      sites: this.listSites(todayISO),
    };
  }

  getDashboardData(todayISO = getLocalTodayISO()) {
    const sites = this.listSites(todayISO);

    const totalWebsites = sites.length;
    const currentlyMonitoring = sites.filter(
      (s) => !s.is_deleted && s.in_monitoring === 'Yes'
    ).length;
    const ninetyDaysPending = sites.filter((s) => !s.is_deleted).length;
    const upcomingDeletions = sites
      .filter((s) => s.ninety_days_status === 'Upcoming Deletion')
      .sort((a, b) => a.days_remaining - b.days_remaining);
    const deletionDue = sites.filter((s) => s.ninety_days_status === 'Deletion Due');
    const overdueForDeletion = sites
      .filter((s) => s.ninety_days_status === 'Overdue')
      .sort((a, b) => a.days_remaining - b.days_remaining);
    const successfullyDeleted = sites.filter((s) => s.is_deleted).length;

    const statusDistribution = [
      {
        name: 'Monitoring',
        count: sites.filter((s) => s.ninety_days_status === 'Monitoring').length,
      },
      { name: 'Upcoming Deletion', count: upcomingDeletions.length },
      { name: 'Deletion Due', count: deletionDue.length },
      { name: 'Overdue', count: overdueForDeletion.length },
      { name: 'Deleted', count: successfullyDeleted },
    ];

    const planCounts = {};
    for (const s of sites) {
      const plan = s.cloudflare_plan || 'N/A';
      planCounts[plan] = (planCounts[plan] || 0) + 1;
    }
    const cloudflarePlanBreakdown = Object.entries(planCounts).map(([name, count]) => ({
      name,
      count,
    }));

    const dueAlerts = [...overdueForDeletion, ...deletionDue];
    const recentRecords = [...sites]
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .slice(0, 8);

    return {
      summary: {
        totalWebsites,
        currentlyMonitoring,
        ninetyDaysPending,
        upcomingDeletionCount: upcomingDeletions.length,
        deletionDueCount: deletionDue.length,
        overdueCount: overdueForDeletion.length,
        successfullyDeleted,
      },
      statusDistribution,
      cloudflarePlanBreakdown,
      upcomingDeletions: upcomingDeletions.slice(0, 10),
      dueAlerts: dueAlerts.slice(0, 10),
      recentRecords,
    };
  }

  getTrackerData(todayISO = getLocalTodayISO()) {
    const sites = this.listSites(todayISO);
    const upcoming = sites
      .filter((s) => s.ninety_days_status === 'Upcoming Deletion')
      .sort((a, b) => a.days_remaining - b.days_remaining);
    const dueToday = sites
      .filter((s) => s.ninety_days_status === 'Deletion Due')
      .sort((a, b) => a.domain_name.localeCompare(b.domain_name));
    const overdue = sites
      .filter((s) => s.ninety_days_status === 'Overdue')
      .sort((a, b) => a.days_remaining - b.days_remaining);
    const deleted = sites
      .filter((s) => s.is_deleted)
      .sort((a, b) =>
        String(b.actual_deletion_date || '').localeCompare(String(a.actual_deletion_date || ''))
      );

    return {
      upcoming,
      dueToday,
      overdue,
      deleted,
    };
  }

  getSettings() {
    const rows = this.db.prepare('SELECT key, value FROM app_settings').all();
    const settings = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    return settings;
  }

  updateSettings(updates, logChange = true) {
    const ts = nowIso();
    const stmt = this.db.prepare(`
      INSERT INTO app_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);

    this.inTransaction(() => {
      for (const [key, value] of Object.entries(updates || {})) {
        if (Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) {
          stmt.run(key, String(value ?? ''), ts);
        }
      }
      if (logChange) {
        this.addActivityLog('Settings Updated', '', 'Application settings updated');
      }
    });

    return this.getSettings();
  }

  listActivityLogs(limit = 200) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 1000);
    return this.db
      .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT ?')
      .all(safeLimit)
      .map(toPlain);
  }

  exportJsonBackup(appVersion = '1.0.0') {
    const sites = this.db.prepare('SELECT * FROM sites ORDER BY id ASC').all().map(toPlain);
    const settings = this.getSettings();
    const activityLogs = this.db
      .prepare('SELECT * FROM activity_logs ORDER BY id ASC')
      .all()
      .map(toPlain);

    return {
      format: 'site-offboarding-manager-backup',
      schemaVersion: 1,
      appVersion,
      exportedAt: nowIso(),
      recordCount: sites.length,
      sites,
      settings,
      activityLogs,
    };
  }

  validateJsonBackup(raw) {
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: 'Backup file is not a valid JSON object.' };
    }
    if (raw.format !== 'site-offboarding-manager-backup' || !Array.isArray(raw.sites)) {
      return {
        valid: false,
        error: 'Invalid backup format. Expected Site Offboarding Manager JSON backup.',
      };
    }

    const seenDomains = new Set();
    const sanitizedSites = [];

    for (let i = 0; i < raw.sites.length; i += 1) {
      const item = raw.sites[i];
      const domain = normalizeDomain(item?.domain_name || item?.normalized_domain);
      const creationDate =
        isoDateToUtcMs(String(item?.offboarding_creation_date || '')) !== null
          ? String(item.offboarding_creation_date).trim()
          : parseFlexibleDate(item?.offboarding_creation_date);

      if (!domain || !creationDate) {
        return {
          valid: false,
          error: `Backup site entry #${i + 1} is missing a valid domain_name or offboarding_creation_date.`,
        };
      }
      if (seenDomains.has(domain)) {
        return {
          valid: false,
          error: `Backup contains duplicate domain "${domain}".`,
        };
      }
      seenDomains.add(domain);

      const isDeleted = Boolean(item.is_deleted);
      const actualDeletionDate = isDeleted
        ? parseFlexibleDate(item.actual_deletion_date) || getLocalTodayISO()
        : null;

      sanitizedSites.push({
        domain_name: cleanText(item.domain_name) || domain,
        normalized_domain: domain,
        live_site_url: cleanText(item.live_site_url),
        prod_url: cleanText(item.prod_url),
        stage_url: cleanText(item.stage_url),
        ticket: cleanText(item.ticket),
        offboarding_creation_date: creationDate,
        current_pointing_to_idx: normalizeEnumValue(
          'current_pointing_to_idx',
          item.current_pointing_to_idx
        ),
        cloudflare_plan: normalizeEnumValue('cloudflare_plan', item.cloudflare_plan),
        cloudflare_zone: normalizeEnumValue('cloudflare_zone', item.cloudflare_zone),
        cloudflare_dns: normalizeEnumValue('cloudflare_dns', item.cloudflare_dns),
        route53: normalizeEnumValue('route53', item.route53),
        in_monitoring: normalizeEnumValue('in_monitoring', item.in_monitoring),
        cloudflare_dns_backup: normalizeEnumValue(
          'cloudflare_dns_backup',
          item.cloudflare_dns_backup
        ),
        notes: cleanText(item.notes),
        deletion_due_date: calculateDeletionDueDate(creationDate),
        is_deleted: isDeleted ? 1 : 0,
        actual_deletion_date: actualDeletionDate,
        created_at: cleanText(item.created_at) || nowIso(),
        updated_at: cleanText(item.updated_at) || nowIso(),
      });
    }

    return {
      valid: true,
      sanitizedSites,
      settings: raw.settings && typeof raw.settings === 'object' ? raw.settings : {},
      activityLogs: Array.isArray(raw.activityLogs) ? raw.activityLogs : [],
      exportedAt: raw.exportedAt || null,
      recordCount: sanitizedSites.length,
    };
  }

  restoreFromJsonBackup(rawBackup, todayISO = getLocalTodayISO()) {
    const check = this.validateJsonBackup(rawBackup);
    if (!check.valid) {
      throw new Error(check.error);
    }

    this.inTransaction(() => {
      this.db.exec('DELETE FROM sites');
      this.db.exec('DELETE FROM activity_logs');

      const insertSite = this.db.prepare(`
        INSERT INTO sites (
          domain_name, normalized_domain, live_site_url, prod_url, stage_url,
          ticket, offboarding_creation_date, current_pointing_to_idx,
          cloudflare_plan, cloudflare_zone, cloudflare_dns, route53,
          in_monitoring, cloudflare_dns_backup, notes,
          deletion_due_date, is_deleted, actual_deletion_date,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const s of check.sanitizedSites) {
        insertSite.run(
          s.domain_name,
          s.normalized_domain,
          s.live_site_url,
          s.prod_url,
          s.stage_url,
          s.ticket,
          s.offboarding_creation_date,
          s.current_pointing_to_idx,
          s.cloudflare_plan,
          s.cloudflare_zone,
          s.cloudflare_dns,
          s.route53,
          s.in_monitoring,
          s.cloudflare_dns_backup,
          s.notes,
          s.deletion_due_date,
          s.is_deleted,
          s.actual_deletion_date,
          s.created_at,
          s.updated_at
        );
      }

      const ts = nowIso();
      const upsertSetting = this.db.prepare(`
        INSERT INTO app_settings (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `);
      for (const [k, v] of Object.entries(check.settings)) {
        if (Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, k)) {
          upsertSetting.run(k, String(v ?? ''), ts);
        }
      }

      const insertLog = this.db.prepare(
        'INSERT INTO activity_logs (action, domain_name, details, created_at) VALUES (?, ?, ?, ?)'
      );
      for (const log of check.activityLogs) {
        insertLog.run(
          cleanText(log?.action) || 'Activity',
          cleanText(log?.domain_name),
          cleanText(log?.details),
          cleanText(log?.created_at) || ts
        );
      }

      this.addActivityLog(
        'Database Restored',
        '',
        `Restored ${check.sanitizedSites.length} site record(s) from JSON backup`
      );
    });

    return {
      restoredCount: check.sanitizedSites.length,
      sites: this.listSites(todayISO),
    };
  }
}

module.exports = {
  SiteDatabase,
  DEFAULT_SETTINGS,
};
