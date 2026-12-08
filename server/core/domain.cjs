'use strict';

const { isoDateToUtcMs, parseFlexibleDate } = require('./dates.cjs');

const ALLOWED_ENUMS = {
  current_pointing_to_idx: ['Yes', 'No', 'Unknown'],
  cloudflare_plan: ['Free', 'Pro', 'Business', 'Enterprise', 'Other', 'N/A'],
  cloudflare_zone: ['Active', 'Removed', 'Pending', 'N/A'],
  cloudflare_dns: ['Active', 'Removed', 'Pending', 'N/A'],
  route53: ['Active', 'Removed', 'Pending', 'N/A'],
  in_monitoring: ['Yes', 'No'],
  cloudflare_dns_backup: ['Completed', 'Pending', 'Not Required'],
};

const DEFAULT_ENUMS = {
  current_pointing_to_idx: 'Unknown',
  cloudflare_plan: 'N/A',
  cloudflare_zone: 'N/A',
  cloudflare_dns: 'N/A',
  route53: 'N/A',
  in_monitoring: 'Yes',
  cloudflare_dns_backup: 'Pending',
};

/**
 * Normalizes a domain name for duplicate detection:
 * - Trims whitespace
 * - Strips protocol/path if someone pasted a URL into the domain field
 * - Converts hostname to lowercase
 * - Removes trailing dots consistently
 */
function normalizeDomain(input) {
  if (input === null || input === undefined) return '';
  let raw = String(input).trim();
  if (!raw) return '';

  // If a full URL was pasted, extract hostname safely
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      raw = parsed.hostname;
    } catch {
      raw = raw.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
    }
  } else if (raw.includes('/')) {
    raw = raw.split('/')[0];
  }

  // Strip port if any
  raw = raw.replace(/:\d+$/, '');

  // Lowercase and remove trailing dots
  raw = raw.toLowerCase().trim().replace(/\.+$/, '');
  return raw;
}

/**
 * Cleans an optional string field while preserving original URL values.
 */
function cleanText(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

/**
 * Normalizes an enum value case-insensitively with sensible synonyms.
 */
function normalizeEnumValue(field, value, fallback = DEFAULT_ENUMS[field]) {
  const allowed = ALLOWED_ENUMS[field];
  if (!allowed) return cleanText(value);
  const raw = cleanText(value);
  if (!raw) return fallback;

  const lower = raw.toLowerCase();
  const exact = allowed.find((opt) => opt.toLowerCase() === lower);
  if (exact) return exact;

  // Common Excel shorthand / boolean synonyms
  if (field === 'current_pointing_to_idx') {
    if (['y', 'true', '1', 'idx'].includes(lower)) return 'Yes';
    if (['n', 'false', '0'].includes(lower)) return 'No';
    if (['unk', 'n/a', 'na', '?'].includes(lower)) return 'Unknown';
  }
  if (field === 'in_monitoring') {
    if (['y', 'true', '1', 'active', 'monitoring'].includes(lower)) return 'Yes';
    if (['n', 'false', '0', 'inactive', 'stopped', 'no'].includes(lower)) return 'No';
  }
  if (field === 'cloudflare_dns_backup') {
    if (['done', 'complete', 'completed', 'yes', 'y', 'true', '1', 'backed up'].includes(lower)) {
      return 'Completed';
    }
    if (['pending', 'no', 'n', 'false', '0', 'todo'].includes(lower)) return 'Pending';
    if (['na', 'n/a', 'not needed', 'none', 'skip'].includes(lower)) return 'Not Required';
  }
  if (['cloudflare_zone', 'cloudflare_dns', 'route53'].includes(field)) {
    if (['yes', 'y', 'on', 'enabled', 'present', 'live'].includes(lower)) return 'Active';
    if (['deleted', 'delete', 'off', 'no', 'n', 'disabled'].includes(lower)) return 'Removed';
    if (['na', 'none', '-'].includes(lower)) return 'N/A';
  }
  if (field === 'cloudflare_plan') {
    if (['na', 'none', '-'].includes(lower)) return 'N/A';
    if (['ent'].includes(lower)) return 'Enterprise';
    if (['biz'].includes(lower)) return 'Business';
  }

  return fallback;
}

/**
 * Validates and sanitizes a site payload for insert or update.
 * Returns { valid, errors, data }.
 */
function validateSitePayload(payload) {
  const errors = [];
  const rawDomain = cleanText(payload?.domain_name);
  const normalizedDomain = normalizeDomain(rawDomain);

  if (!rawDomain || !normalizedDomain) {
    errors.push('Domain Name is required.');
  } else if (!/^[a-z0-9._-]+$/i.test(normalizedDomain) || normalizedDomain.length < 2) {
    errors.push('Domain Name must be a valid hostname (e.g. example.com).');
  }

  const rawDate = payload?.offboarding_creation_date;
  let creationDate = null;
  if (rawDate !== undefined && rawDate !== null && String(rawDate).trim() !== '') {
    creationDate =
      isoDateToUtcMs(String(rawDate).trim()) !== null
        ? String(rawDate).trim()
        : parseFlexibleDate(rawDate);
    if (!creationDate) {
      errors.push('Offboarding Creation Date is invalid. Use a valid date (YYYY-MM-DD).');
    }
  } else {
    errors.push('Offboarding Creation Date is required.');
  }

  const data = {
    domain_name: normalizedDomain || rawDomain,
    normalized_domain: normalizedDomain,
    live_site_url: cleanText(payload?.live_site_url),
    prod_url: cleanText(payload?.prod_url),
    stage_url: cleanText(payload?.stage_url),
    ticket: cleanText(payload?.ticket),
    offboarding_creation_date: creationDate,
    current_pointing_to_idx: normalizeEnumValue('current_pointing_to_idx', payload?.current_pointing_to_idx),
    cloudflare_plan: normalizeEnumValue('cloudflare_plan', payload?.cloudflare_plan),
    cloudflare_zone: normalizeEnumValue('cloudflare_zone', payload?.cloudflare_zone),
    cloudflare_dns: normalizeEnumValue('cloudflare_dns', payload?.cloudflare_dns),
    route53: normalizeEnumValue('route53', payload?.route53),
    in_monitoring: normalizeEnumValue('in_monitoring', payload?.in_monitoring),
    cloudflare_dns_backup: normalizeEnumValue('cloudflare_dns_backup', payload?.cloudflare_dns_backup),
    notes: cleanText(payload?.notes),
  };

  return {
    valid: errors.length === 0,
    errors,
    data,
  };
}

module.exports = {
  ALLOWED_ENUMS,
  DEFAULT_ENUMS,
  normalizeDomain,
  cleanText,
  normalizeEnumValue,
  validateSitePayload,
};
