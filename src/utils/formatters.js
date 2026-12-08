export const ENUM_OPTIONS = {
  current_pointing_to_idx: ['Yes', 'No', 'Unknown'],
  cloudflare_plan: ['Free', 'Pro', 'Business', 'Enterprise', 'Other', 'N/A'],
  cloudflare_zone: ['Active', 'Removed', 'Pending', 'N/A'],
  cloudflare_dns: ['Active', 'Removed', 'Pending', 'N/A'],
  route53: ['Active', 'Removed', 'Pending', 'N/A'],
  in_monitoring: ['Yes', 'No'],
  cloudflare_dns_backup: ['Completed', 'Pending', 'Not Required'],
  ninety_days_status: [
    'Monitoring',
    'Upcoming Deletion',
    'Deletion Due',
    'Overdue',
    'Deleted',
  ],
};

export const MAPPABLE_FIELDS = [
  { key: 'domain_name', label: 'Domain Name *', required: true },
  { key: 'live_site_url', label: 'Live Site URL', required: false },
  { key: 'prod_url', label: 'PROD URL', required: false },
  { key: 'stage_url', label: 'STAGE URL', required: false },
  { key: 'ticket', label: 'Ticket', required: false },
  { key: 'offboarding_creation_date', label: 'Offboarding Creation Date *', required: true },
  { key: 'current_pointing_to_idx', label: 'Current Pointing to IDX', required: false },
  { key: 'cloudflare_plan', label: 'Cloudflare Plan', required: false },
  { key: 'cloudflare_zone', label: 'Cloudflare Zone', required: false },
  { key: 'cloudflare_dns', label: 'Cloudflare DNS', required: false },
  { key: 'route53', label: 'Route53', required: false },
  { key: 'in_monitoring', label: 'In Monitoring', required: false },
  { key: 'cloudflare_dns_backup', label: 'Cloudflare DNS Backup', required: false },
  { key: 'notes', label: 'Notes', required: false },
];

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(isoDate, format = 'DD MMM YYYY') {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate).trim());
  if (!match) return String(isoDate);
  const year = match[1];
  const monthNum = Number(match[2]);
  const day = match[3];
  const mm = match[2];
  const mmm = MONTH_SHORT[monthNum - 1] || mm;

  switch (format) {
    case 'YYYY-MM-DD':
      return `${year}-${mm}-${day}`;
    case 'DD/MM/YYYY':
      return `${day}/${mm}/${year}`;
    case 'MM/DD/YYYY':
      return `${mm}/${day}/${year}`;
    case 'DD MMM YYYY':
    default:
      return `${day} ${mmm} ${year}`;
  }
}

export function formatTimestamp(isoTs) {
  if (!isoTs) return '—';
  const d = new Date(isoTs);
  if (Number.isNaN(d.getTime())) return String(isoTs);
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function add90DaysPreview(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!match) return '';
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const due = new Date(utc + 90 * 86400000);
  const y = due.getUTCFullYear();
  const m = String(due.getUTCMonth() + 1).padStart(2, '0');
  const d = String(due.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDaysRemaining(site) {
  if (!site) return '—';
  if (site.is_deleted) return 'Deleted';
  const days = site.days_remaining;
  if (days === null || days === undefined) return '—';
  if (days > 0) return `${days} day${days === 1 ? '' : 's'} left`;
  if (days === 0) return 'Due today';
  const overdue = Math.abs(days);
  return `${overdue} day${overdue === 1 ? '' : 's'} overdue`;
}
