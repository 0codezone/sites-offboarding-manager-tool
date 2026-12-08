'use strict';

const XLSX = require('xlsx');
const {
  computeNinetyDayFields,
  formatDisplayDate,
  parseFlexibleDate,
  getLocalTodayISO,
} = require('./dates.cjs');
const {
  cleanText,
  normalizeDomain,
  normalizeEnumValue,
  validateSitePayload,
} = require('./domain.cjs');

/**
 * Application fields available for Excel column mapping.
 */
const MAPPABLE_FIELDS = [
  { key: 'domain_name', label: 'Domain Name', required: true },
  { key: 'live_site_url', label: 'Live Site URL', required: false },
  { key: 'prod_url', label: 'PROD URL', required: false },
  { key: 'stage_url', label: 'STAGE URL', required: false },
  { key: 'ticket', label: 'Ticket', required: false },
  { key: 'offboarding_creation_date', label: 'Offboarding Creation Date', required: true },
  { key: 'current_pointing_to_idx', label: 'Current Pointing to IDX', required: false },
  { key: 'cloudflare_plan', label: 'Cloudflare Plan', required: false },
  { key: 'cloudflare_zone', label: 'Cloudflare Zone', required: false },
  { key: 'cloudflare_dns', label: 'Cloudflare DNS', required: false },
  { key: 'route53', label: 'Route53', required: false },
  { key: 'in_monitoring', label: 'In Monitoring', required: false },
  { key: 'cloudflare_dns_backup', label: 'Cloudflare DNS Backup', required: false },
  { key: 'notes', label: 'Notes', required: false },
];

const HEADER_ALIASES = {
  domain_name: [
    'domain', 'domain name', 'domain_name', 'website', 'site', 'site name',
    'hostname', 'host', 'domain/site', 'website name', 'url domain',
  ],
  live_site_url: [
    'live site url', 'live_site_url', 'live url', 'live site', 'live',
    'website url', 'site url', 'current url', 'public url',
  ],
  prod_url: [
    'prod url', 'prod_url', 'production url', 'prod', 'production', 'prod site',
  ],
  stage_url: [
    'stage url', 'stage_url', 'staging url', 'stage', 'staging', 'uat url',
  ],
  ticket: [
    'ticket', 'ticket number', 'ticket no', 'ticket id', 'jira', 'jira ticket',
    'servicenow', 'snow', 'inc', 'chg', 'reference', 'ticket ref',
  ],
  offboarding_creation_date: [
    'offboarding creation date', 'offboarding_creation_date', 'creation date',
    'created date', 'offboarding date', 'offboard date', 'start date',
    'date created', 'date', 'request date',
  ],
  current_pointing_to_idx: [
    'current pointing to idx', 'current_pointing_to_idx', 'pointing to idx',
    'pointing idx', 'idx', 'is pointing to idx', 'pointed to idx',
  ],
  cloudflare_plan: [
    'cloudflare plan', 'cloudflare_plan', 'cf plan', 'plan', 'cf tier',
  ],
  cloudflare_zone: [
    'cloudflare zone', 'cloudflare_zone', 'cf zone', 'zone', 'zone status',
  ],
  cloudflare_dns: [
    'cloudflare dns', 'cloudflare_dns', 'cf dns', 'dns', 'dns status',
  ],
  route53: [
    'route53', 'route 53', 'aws route53', 'aws route 53', 'r53',
  ],
  in_monitoring: [
    'in monitoring', 'in_monitoring', 'monitoring', 'monitored', 'is monitoring',
  ],
  cloudflare_dns_backup: [
    'cloudflare dns backup', 'cloudflare_dns_backup', 'dns backup',
    'cf dns backup', 'cf backup', 'backup status', 'zone backup',
  ],
  notes: [
    'notes', 'note', 'comments', 'comment', 'remarks', 'remark', 'details', 'description',
  ],
};

function normalizeHeader(header) {
  return String(header || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Auto-suggests mapping from Excel headers to app field keys.
 * Returns { mapping: { [excelHeader]: fieldKey | '' }, unmappedHeaders: string[] }
 */
function suggestColumnMapping(headers) {
  const mapping = {};
  const usedFields = new Set();

  for (const header of headers) {
    const norm = normalizeHeader(header);
    let matchedField = '';

    for (const [fieldKey, aliases] of Object.entries(HEADER_ALIASES)) {
      if (usedFields.has(fieldKey)) continue;
      if (aliases.includes(norm)) {
        matchedField = fieldKey;
        usedFields.add(fieldKey);
        break;
      }
    }

    // Fallback partial match if exact alias not found
    if (!matchedField) {
      for (const [fieldKey, aliases] of Object.entries(HEADER_ALIASES)) {
        if (usedFields.has(fieldKey)) continue;
        if (aliases.some((alias) => norm.includes(alias) && alias.length >= 4)) {
          matchedField = fieldKey;
          usedFields.add(fieldKey);
          break;
        }
      }
    }

    mapping[header] = matchedField;
  }

  const unmappedHeaders = headers.filter((h) => !mapping[h]);
  return { mapping, unmappedHeaders };
}

/**
 * Reads an Excel workbook from a Buffer and returns sheet names & raw preview metadata.
 */
function readWorkbookSheets(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const sheets = {};

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });

    // Find first non-empty row as headers
    let headerRowIdx = 0;
    while (
      headerRowIdx < matrix.length &&
      matrix[headerRowIdx].every((cell) => cleanText(cell) === '')
    ) {
      headerRowIdx += 1;
    }

    const rawHeaders = matrix[headerRowIdx] || [];
    const headers = [];
    const headerColIndices = [];
    const seenHeaderCounts = {};

    rawHeaders.forEach((cell, idx) => {
      const base = cleanText(cell);
      if (!base) return;
      seenHeaderCounts[base] = (seenHeaderCounts[base] || 0) + 1;
      const uniqueName =
        seenHeaderCounts[base] > 1 ? `${base} (${seenHeaderCounts[base]})` : base;
      headers.push(uniqueName);
      headerColIndices.push(idx);
    });

    const rows = [];
    for (let r = headerRowIdx + 1; r < matrix.length; r += 1) {
      const rowArr = matrix[r] || [];
      const rowObj = {};
      let hasAnyValue = false;

      headers.forEach((h, i) => {
        const val = rowArr[headerColIndices[i]];
        const str = val === null || val === undefined ? '' : val;
        if (cleanText(str) !== '') hasAnyValue = true;
        rowObj[h] = str;
      });

      if (hasAnyValue) {
        rows.push({
          excelRowNumber: r + 1,
          raw: rowObj,
        });
      }
    }

    const { mapping, unmappedHeaders } = suggestColumnMapping(headers);
    sheets[sheetName] = {
      sheetName,
      headers,
      rows,
      totalRows: rows.length,
      suggestedMapping: mapping,
      unmappedHeaders,
    };
  }

  return {
    sheetNames: workbook.SheetNames,
    sheets,
  };
}

/**
 * Evaluates parsed rows against column mapping, existing domains, and chosen import mode.
 */
function analyzeImportRows({
  rows,
  headers,
  columnMapping,
  existingDomainsSet,
  importMode = 'add_only', // 'add_only' | 'upsert' | 'skip_duplicates'
  appendUnmappedToNotes = true,
  todayISO = getLocalTodayISO(),
}) {
  const unmappedHeaders = headers.filter((h) => !columnMapping[h]);
  const seenInFile = new Set();
  const analyzedRows = [];

  let newCount = 0;
  let existingCount = 0;
  let toUpdateCount = 0;
  let skippedCount = 0;
  let invalidCount = 0;
  let duplicateInFileCount = 0;

  for (const rowItem of rows) {
    const raw = rowItem.raw || {};
    const draft = {};

    for (const header of headers) {
      const targetField = columnMapping[header];
      if (!targetField) continue;
      const val = raw[header];
      if (targetField === 'offboarding_creation_date') {
        draft[targetField] = parseFlexibleDate(val) || cleanText(val);
      } else {
        draft[targetField] = val;
      }
    }

    if (appendUnmappedToNotes && unmappedHeaders.length > 0) {
      const extraParts = [];
      for (const uh of unmappedHeaders) {
        const val = cleanText(raw[uh]);
        if (val !== '') {
          extraParts.push(`${uh}: ${val}`);
        }
      }
      if (extraParts.length > 0) {
        const baseNotes = cleanText(draft.notes);
        const extraBlock = extraParts.join(' | ');
        draft.notes = baseNotes ? `${baseNotes}\n[Imported Extras] ${extraBlock}` : `[Imported Extras] ${extraBlock}`;
      }
    }

    // Validate mandatory fields and normalize enums
    const validation = validateSitePayload(draft);
    const normDomain = validation.data.normalized_domain;
    const isDuplicateInFile = Boolean(normDomain && seenInFile.has(normDomain));
    if (normDomain) seenInFile.add(normDomain);

    const existsInDb = Boolean(normDomain && existingDomainsSet.has(normDomain));
    if (existsInDb) existingCount += 1;

    let action = 'insert';
    let reason = '';

    if (!validation.valid) {
      action = 'invalid';
      reason = validation.errors.join(' ');
      invalidCount += 1;
    } else if (isDuplicateInFile) {
      action = 'skip_duplicate_file';
      reason = 'Duplicate domain within Excel file';
      duplicateInFileCount += 1;
      skippedCount += 1;
    } else if (existsInDb) {
      if (importMode === 'upsert') {
        action = 'update';
        reason = 'Existing domain will be updated';
        toUpdateCount += 1;
      } else {
        action = 'skip_existing';
        reason = 'Domain already exists in database';
        skippedCount += 1;
      }
    } else {
      action = 'insert';
      reason = 'New domain will be added';
      newCount += 1;
    }

    const computed = validation.valid
      ? computeNinetyDayFields(
          {
            offboarding_creation_date: validation.data.offboarding_creation_date,
            is_deleted: false,
          },
          todayISO
        )
      : { deletion_due_date: null, days_remaining: null, ninety_days_status: 'Invalid' };

    analyzedRows.push({
      excelRowNumber: rowItem.excelRowNumber,
      raw,
      data: validation.data,
      computed,
      valid: validation.valid,
      errors: validation.errors,
      existsInDb,
      isDuplicateInFile,
      action,
      reason,
    });
  }

  return {
    rows: analyzedRows,
    unmappedHeaders,
    summary: {
      totalRows: rows.length,
      newCount,
      existingCount,
      toUpdateCount,
      skippedCount,
      invalidCount,
      duplicateInFileCount,
    },
  };
}

/**
 * Generates an Excel workbook Buffer for exporting sites.
 */
function buildSitesExportBuffer(sites, dateFormat = 'DD MMM YYYY') {
  const exportRows = sites.map((site) => ({
    'ID': site.id,
    'Domain Name': site.domain_name || '',
    'Live Site URL': site.live_site_url || '',
    'PROD URL': site.prod_url || '',
    'STAGE URL': site.stage_url || '',
    'Ticket': site.ticket || '',
    'Offboarding Creation Date': site.offboarding_creation_date
      ? formatDisplayDate(site.offboarding_creation_date, dateFormat)
      : '',
    'Current Pointing to IDX': site.current_pointing_to_idx || '',
    'Cloudflare Plan': site.cloudflare_plan || '',
    'Cloudflare Zone': site.cloudflare_zone || '',
    'Cloudflare DNS': site.cloudflare_dns || '',
    'Route53': site.route53 || '',
    'In Monitoring': site.in_monitoring || '',
    'Cloudflare DNS Backup': site.cloudflare_dns_backup || '',
    'Deletion Due Date': site.deletion_due_date
      ? formatDisplayDate(site.deletion_due_date, dateFormat)
      : '',
    'Days Remaining': site.is_deleted
      ? 'Deleted'
      : site.days_remaining !== null && site.days_remaining !== undefined
        ? site.days_remaining
        : '',
    '90 Days Status': site.ninety_days_status || '',
    'Actual Deletion Date': site.actual_deletion_date
      ? formatDisplayDate(site.actual_deletion_date, dateFormat)
      : '',
    'Notes': site.notes || '',
    'Created At': site.created_at || '',
    'Updated At': site.updated_at || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportRows, {
    header: [
      'ID',
      'Domain Name',
      'Live Site URL',
      'PROD URL',
      'STAGE URL',
      'Ticket',
      'Offboarding Creation Date',
      'Current Pointing to IDX',
      'Cloudflare Plan',
      'Cloudflare Zone',
      'Cloudflare DNS',
      'Route53',
      'In Monitoring',
      'Cloudflare DNS Backup',
      'Deletion Due Date',
      'Days Remaining',
      '90 Days Status',
      'Actual Deletion Date',
      'Notes',
      'Created At',
      'Updated At',
    ],
  });

  // Readable column widths
  worksheet['!cols'] = [
    { wch: 8 },
    { wch: 28 },
    { wch: 32 },
    { wch: 32 },
    { wch: 32 },
    { wch: 16 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 20 },
    { wch: 36 },
    { wch: 22 },
    { wch: 22 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Offboarding Sites');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  MAPPABLE_FIELDS,
  suggestColumnMapping,
  readWorkbookSheets,
  analyzeImportRows,
  buildSitesExportBuffer,
};
