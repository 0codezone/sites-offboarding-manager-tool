'use strict';

const MS_PER_DAY = 86400000;

/**
 * Returns today's local calendar date as YYYY-MM-DD.
 * Uses local year/month/day so midnight transitions match the user's clock.
 */
function getLocalTodayISO(referenceDate = new Date()) {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a strict YYYY-MM-DD string into UTC midnight milliseconds.
 * Returns null if invalid calendar date (e.g. 2026-02-30).
 */
function isoDateToUtcMs(isoDate) {
  if (typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

/**
 * Converts UTC midnight milliseconds to YYYY-MM-DD.
 */
function utcMsToIsoDate(utcMs) {
  const d = new Date(utcMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds a number of calendar days to a YYYY-MM-DD date using UTC arithmetic.
 */
function addCalendarDays(isoDate, days) {
  const utc = isoDateToUtcMs(isoDate);
  if (utc === null) return null;
  return utcMsToIsoDate(utc + days * MS_PER_DAY);
}

/**
 * Calculates deletion_due_date = offboarding_creation_date + 90 calendar days.
 */
function calculateDeletionDueDate(offboardingCreationDate) {
  return addCalendarDays(offboardingCreationDate, 90);
}

/**
 * Computes exact integer calendar days from todayISO to targetISO.
 */
function diffCalendarDays(targetISO, todayISO = getLocalTodayISO()) {
  const targetMs = isoDateToUtcMs(targetISO);
  const todayMs = isoDateToUtcMs(todayISO);
  if (targetMs === null || todayMs === null) return null;
  return Math.round((targetMs - todayMs) / MS_PER_DAY);
}

/**
 * Computes dynamic 90-day fields for a site record.
 */
function computeNinetyDayFields(record, todayISO = getLocalTodayISO()) {
  const dueDate =
    record.deletion_due_date && isoDateToUtcMs(record.deletion_due_date) !== null
      ? record.deletion_due_date
      : calculateDeletionDueDate(record.offboarding_creation_date);

  const isDeleted = Boolean(record.is_deleted);
  const daysRemaining = dueDate ? diffCalendarDays(dueDate, todayISO) : null;

  let status = 'Monitoring';
  if (isDeleted) {
    status = 'Deleted';
  } else if (daysRemaining === null) {
    status = 'Monitoring';
  } else if (daysRemaining > 15) {
    status = 'Monitoring';
  } else if (daysRemaining >= 1) {
    status = 'Upcoming Deletion';
  } else if (daysRemaining === 0) {
    status = 'Deletion Due';
  } else {
    status = 'Overdue';
  }

  return {
    deletion_due_date: dueDate,
    days_remaining: daysRemaining,
    ninety_days_status: status,
  };
}

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

/**
 * Parses common date inputs (ISO, Date object, Excel serial number, DD MMM YYYY, DD/MM/YYYY, MM/DD/YYYY)
 * into a canonical YYYY-MM-DD string, avoiding timezone off-by-one shifts.
 */
function parseFlexibleDate(value) {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    // SheetJS with cellDates:true or JS Dates may carry local or UTC midnight;
    // extract UTC if near UTC midnight, otherwise local components.
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${d}`;
    return isoDateToUtcMs(iso) !== null ? iso : null;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel serial date (days since 1899-12-30, accounting for Excel 1900 leap-year bug)
    if (value > 0 && value < 2958466) {
      const wholeDays = Math.floor(value);
      const utcMs = Date.UTC(1899, 11, 30) + wholeDays * MS_PER_DAY;
      return utcMsToIsoDate(utcMs);
    }
    return null;
  }

  const raw = String(value).trim();
  if (!raw) return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD (with optional time suffix)
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(raw);
  if (m) {
    const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    return isoDateToUtcMs(iso) !== null ? iso : null;
  }

  // 2. DD MMM YYYY or D-MMM-YYYY (e.g., 01 Dec 2026, 1-December-2026)
  m = /^(\d{1,2})[\s/-]+([A-Za-z]+)[\s,/-]+(\d{4})$/.exec(raw);
  if (m) {
    const monthNum = MONTHS[m[2].toLowerCase()];
    if (monthNum) {
      const iso = `${m[3]}-${String(monthNum).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return isoDateToUtcMs(iso) !== null ? iso : null;
    }
  }

  // 3. MMM DD, YYYY (e.g., Dec 01, 2026)
  m = /^([A-Za-z]+)[\s]+(\d{1,2})[\s,]+(\d{4})$/.exec(raw);
  if (m) {
    const monthNum = MONTHS[m[1].toLowerCase()];
    if (monthNum) {
      const iso = `${m[3]}-${String(monthNum).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
      return isoDateToUtcMs(iso) !== null ? iso : null;
    }
  }

  // 4. Numeric slash/dash: DD/MM/YYYY or MM/DD/YYYY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(raw);
  if (m) {
    const p1 = Number(m[1]);
    const p2 = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;

    let day;
    let month;
    if (p1 > 12) {
      day = p1;
      month = p2;
    } else if (p2 > 12) {
      month = p1;
      day = p2;
    } else {
      // Default to DD/MM/YYYY when ambiguous (standard enterprise / non-US Excel),
      // while keeping valid calendar check.
      day = p1;
      month = p2;
    }

    const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return isoDateToUtcMs(iso) !== null ? iso : null;
  }

  return null;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats YYYY-MM-DD according to user preference.
 */
function formatDisplayDate(isoDate, format = 'DD MMM YYYY') {
  if (!isoDate) return '—';
  const utc = isoDateToUtcMs(isoDate);
  if (utc === null) return String(isoDate);
  const d = new Date(utc);
  const year = d.getUTCFullYear();
  const monthNum = d.getUTCMonth() + 1;
  const dayNum = d.getUTCDate();
  const mm = String(monthNum).padStart(2, '0');
  const dd = String(dayNum).padStart(2, '0');
  const mmm = MONTH_SHORT[monthNum - 1];

  switch (format) {
    case 'YYYY-MM-DD':
      return `${year}-${mm}-${dd}`;
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${year}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${year}`;
    case 'DD MMM YYYY':
    default:
      return `${dd} ${mmm} ${year}`;
  }
}

module.exports = {
  MS_PER_DAY,
  getLocalTodayISO,
  isoDateToUtcMs,
  utcMsToIsoDate,
  addCalendarDays,
  calculateDeletionDueDate,
  diffCalendarDays,
  computeNinetyDayFields,
  parseFlexibleDate,
  formatDisplayDate,
};
