import React from 'react';

const STATUS_STYLES = {
  'Monitoring': 'bg-slate-100 text-slate-700 border-slate-200',
  'Upcoming Deletion': 'bg-amber-50 text-amber-700 border-amber-200',
  'Deletion Due': 'bg-orange-50 text-orange-700 border-orange-200',
  'Overdue': 'bg-red-50 text-red-700 border-red-200',
  'Deleted': 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const INFRA_STYLES = {
  'Active': 'bg-blue-50 text-blue-700 border-blue-200',
  'Removed': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Pending': 'bg-amber-50 text-amber-700 border-amber-200',
  'Completed': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Not Required': 'bg-slate-100 text-slate-600 border-slate-200',
  'Yes': 'bg-slate-100 text-slate-800 border-slate-200',
  'No': 'bg-slate-50 text-slate-500 border-slate-200',
  'Unknown': 'bg-slate-50 text-slate-500 border-slate-200',
  'N/A': 'bg-slate-50 text-slate-400 border-slate-200',
};

export function NinetyDayBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border whitespace-nowrap ${cls}`}>
      {status || 'Unknown'}
    </span>
  );
}

export function InfraBadge({ value }) {
  const display = value || 'N/A';
  const cls = INFRA_STYLES[display] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border whitespace-nowrap ${cls}`}>
      {display}
    </span>
  );
}
