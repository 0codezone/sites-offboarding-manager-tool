import React from 'react';
import { BellRing, CheckCircle2, X, ArrowRight } from 'lucide-react';
import { NinetyDayBadge } from './StatusBadge.jsx';
import { formatDate, formatDaysRemaining } from '../utils/formatters.js';

export default function ReminderModal({
  open,
  overdue = [],
  dueToday = [],
  dateFormat,
  onClose,
  onOpenTracker,
  onMarkDeleted,
}) {
  if (!open) return null;

  const totalAlerts = overdue.length + dueToday.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-amber-50 text-amber-600 border border-amber-200">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                90-Day Deletion Reminders
              </h2>
              <p className="text-xs text-slate-500">
                {totalAlerts === 0
                  ? 'No websites are currently due or overdue for deletion.'
                  : `${overdue.length} overdue and ${dueToday.length} due today — manual verification required before marking deleted.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {totalAlerts === 0 ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-6 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600 mb-2" />
              <p className="text-sm font-medium text-slate-800">All caught up</p>
              <p className="text-xs text-slate-500 mt-1">
                No websites have reached or passed their 90-day deletion due date.
              </p>
            </div>
          ) : (
            <>
              {overdue.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-red-700 mb-2">
                    Overdue for Deletion ({overdue.length})
                  </h3>
                  <div className="divide-y divide-slate-200 rounded-md border border-red-200 bg-white">
                    {overdue.map((site) => (
                      <div
                        key={site.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {site.domain_name}
                            </span>
                            <NinetyDayBadge status={site.ninety_days_status} />
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-x-3">
                            <span>Ticket: {site.ticket || '—'}</span>
                            <span>Due: {formatDate(site.deletion_due_date, dateFormat)}</span>
                            <span className="font-medium text-red-600">
                              {formatDaysRemaining(site)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onMarkDeleted(site)}
                          className="shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Mark as Deleted
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {dueToday.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-orange-700 mb-2">
                    Deletion Due Today ({dueToday.length})
                  </h3>
                  <div className="divide-y divide-slate-200 rounded-md border border-orange-200 bg-white">
                    {dueToday.map((site) => (
                      <div
                        key={site.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {site.domain_name}
                            </span>
                            <NinetyDayBadge status={site.ninety_days_status} />
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-x-3">
                            <span>Ticket: {site.ticket || '—'}</span>
                            <span>Due: {formatDate(site.deletion_due_date, dateFormat)}</span>
                            <span className="font-medium text-orange-600">Due today</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onMarkDeleted(site)}
                          className="shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Mark as Deleted
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 rounded-b-lg">
          <span className="text-xs text-slate-500">
            Records are never deleted automatically.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={onOpenTracker}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Open Deletion Tracker
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
