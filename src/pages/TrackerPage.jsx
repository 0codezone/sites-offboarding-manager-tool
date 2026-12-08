import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Eye,
} from 'lucide-react';
import { NinetyDayBadge } from '../components/StatusBadge.jsx';
import { formatDate, formatDaysRemaining } from '../utils/formatters.js';

function TrackerSection({
  title,
  subtitle,
  icon: Icon,
  headerTone,
  items,
  dateFormat,
  emptyText,
  showMarkDeleted = false,
  onViewSite,
  onMarkDeleted,
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className={`flex items-center justify-between px-5 py-3.5 border-b border-slate-200 ${headerTone}`}>
        <div className="flex items-center gap-2.5">
          <Icon className="h-4 w-4 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {title} ({items.length})
            </h2>
            <p className="text-xs text-slate-600">{subtitle}</p>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-slate-500">{emptyText}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Domain</th>
                <th className="px-4 py-2.5 font-semibold">Ticket</th>
                <th className="px-4 py-2.5 font-semibold">Creation Date</th>
                <th className="px-4 py-2.5 font-semibold">Deletion Due Date</th>
                <th className="px-4 py-2.5 font-semibold">Remaining / Actual</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((site) => (
                <tr key={site.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                    {site.domain_name}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                    {site.ticket || '—'}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-slate-700 whitespace-nowrap">
                    {formatDate(site.offboarding_creation_date, dateFormat)}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    {formatDate(site.deletion_due_date, dateFormat)}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums whitespace-nowrap">
                    {site.is_deleted ? (
                      <span className="text-emerald-700 font-medium">
                        Deleted {formatDate(site.actual_deletion_date, dateFormat)}
                      </span>
                    ) : (
                      <span
                        className={
                          site.days_remaining < 0
                            ? 'text-red-600 font-semibold'
                            : site.days_remaining === 0
                              ? 'text-orange-600 font-semibold'
                              : 'text-amber-700 font-medium'
                        }
                      >
                        {formatDaysRemaining(site)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <NinetyDayBadge status={site.ninety_days_status} />
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onViewSite(site)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3 w-3" />
                        View
                      </button>
                      {showMarkDeleted && !site.is_deleted && (
                        <button
                          type="button"
                          onClick={() => onMarkDeleted(site)}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Mark as Deleted
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function TrackerPage({
  trackerData,
  dateFormat,
  onViewSite,
  onMarkDeleted,
  onReviewReminders,
}) {
  const overdue = trackerData?.overdue || [];
  const dueToday = trackerData?.dueToday || [];
  const upcoming = trackerData?.upcoming || [];
  const deleted = trackerData?.deleted || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">90 Days Deletion Tracker</h1>
          <p className="text-sm text-slate-500">
            Track offboarding deadlines by calendar days. Sites are never automatically deleted—confirm deletion only after infrastructure removal.
          </p>
        </div>
        <button
          type="button"
          onClick={onReviewReminders}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
        >
          <BellRing className="h-4 w-4 text-amber-600" />
          Review Reminders
        </button>
      </div>

      {/* 3. Overdue Websites (highest urgency first) */}
      <TrackerSection
        title="Overdue Websites"
        subtitle="90-day deletion due date has passed and website has not been marked deleted"
        icon={AlertOctagon}
        headerTone="bg-red-50/70 text-red-700"
        items={overdue}
        dateFormat={dateFormat}
        emptyText="No websites are overdue for deletion."
        showMarkDeleted
        onViewSite={onViewSite}
        onMarkDeleted={onMarkDeleted}
      />

      {/* 2. Deletion Due Today */}
      <TrackerSection
        title="Deletion Due Today"
        subtitle="90-day period completes today — verify manual deletion and confirm"
        icon={AlertTriangle}
        headerTone="bg-orange-50/70 text-orange-700"
        items={dueToday}
        dateFormat={dateFormat}
        emptyText="No websites are due for deletion today."
        showMarkDeleted
        onViewSite={onViewSite}
        onMarkDeleted={onMarkDeleted}
      />

      {/* 1. Upcoming Deletions (next 15 days) */}
      <TrackerSection
        title="Upcoming Deletions (Next 15 Days)"
        subtitle="Websites whose 90-day offboarding period ends within 1 to 15 days"
        icon={Clock}
        headerTone="bg-amber-50/60 text-amber-700"
        items={upcoming}
        dateFormat={dateFormat}
        emptyText="No websites are scheduled for deletion within the next 15 days."
        showMarkDeleted
        onViewSite={onViewSite}
        onMarkDeleted={onMarkDeleted}
      />

      {/* 4. Successfully Deleted Websites */}
      <TrackerSection
        title="Successfully Deleted Websites"
        subtitle="Confirmed deleted websites retained in the database for historical tracking"
        icon={CheckCircle2}
        headerTone="bg-emerald-50/60 text-emerald-700"
        items={deleted}
        dateFormat={dateFormat}
        emptyText="No websites have been marked as deleted yet."
        showMarkDeleted={false}
        onViewSite={onViewSite}
        onMarkDeleted={onMarkDeleted}
      />
    </div>
  );
}
