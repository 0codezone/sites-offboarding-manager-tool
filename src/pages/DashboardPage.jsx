import React, { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { NinetyDayBadge } from '../components/StatusBadge.jsx';
import { formatDate, formatDaysRemaining, formatTimestamp } from '../utils/formatters.js';

const STATUS_CHART_COLORS = {
  'Monitoring': '#64748b',
  'Upcoming Deletion': '#d97706',
  'Deletion Due': '#ea580c',
  'Overdue': '#dc2626',
  'Deleted': '#059669',
};

export default function DashboardPage({
  dashboardData,
  recentLogs = [],
  dateFormat,
  onNavigate,
  onQuickSearch,
  onViewSite,
  onMarkDeleted,
}) {
  const [searchInput, setSearchInput] = useState('');

  const summary = dashboardData?.summary || {
    totalWebsites: 0,
    currentlyMonitoring: 0,
    ninetyDaysPending: 0,
    upcomingDeletionCount: 0,
    deletionDueCount: 0,
    overdueCount: 0,
    successfullyDeleted: 0,
  };

  const statusDistribution = dashboardData?.statusDistribution || [];
  const upcomingDeletions = dashboardData?.upcomingDeletions || [];
  const dueAlerts = dashboardData?.dueAlerts || [];
  const recentRecords = dashboardData?.recentRecords || [];

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    onQuickSearch(searchInput.trim());
  };

  const cards = [
    {
      label: 'Total Websites',
      value: summary.totalWebsites,
      icon: Globe,
      accent: 'text-slate-700 bg-slate-100',
      onClick: () => onNavigate('sites'),
    },
    {
      label: 'Currently Monitoring',
      value: summary.currentlyMonitoring,
      icon: Activity,
      accent: 'text-blue-700 bg-blue-50',
      onClick: () => onNavigate('sites', { monitoring: 'Yes' }),
    },
    {
      label: '90 Days Pending',
      value: summary.ninetyDaysPending,
      icon: Clock,
      accent: 'text-amber-700 bg-amber-50',
      onClick: () => onNavigate('tracker'),
    },
    {
      label: 'Deletion Due',
      value: summary.deletionDueCount,
      icon: AlertTriangle,
      accent: 'text-orange-700 bg-orange-50',
      onClick: () => onNavigate('tracker'),
    },
    {
      label: 'Overdue for Deletion',
      value: summary.overdueCount,
      icon: AlertOctagon,
      accent: 'text-red-700 bg-red-50',
      onClick: () => onNavigate('tracker'),
    },
    {
      label: 'Successfully Deleted',
      value: summary.successfullyDeleted,
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50',
      onClick: () => onNavigate('sites', { status: 'Deleted' }),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Search Shortcut */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Offboarding Overview</h1>
          <p className="text-sm text-slate-500">
            Live local database summary of domains, monitoring, and 90-day deletion schedules.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full md:w-96">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Quick search domain, ticket, or URL..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 shrink-0"
          >
            Find
          </button>
        </form>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <span className={`flex h-7 w-7 items-center justify-center rounded-md ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">
                {card.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Empty database welcome state */}
      {summary.totalWebsites === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
          <Globe className="mx-auto h-10 w-10 text-slate-400 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">No Offboarding Websites Yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Import your existing Excel offboarding spreadsheet or add your first website record to begin tracking 90-day deletions locally.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('import-export')}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Import Excel Sheet
            </button>
            <button
              type="button"
              onClick={() => onNavigate('add-site')}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Add New Site
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Section A: Chart + Deletion Due Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Offboarding Status Breakdown</h2>
                  <p className="text-xs text-slate-500">
                    Active monitoring vs. upcoming, due, overdue, and deleted
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusDistribution} margin={{ top: 10, right: 12, left: -16, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                      interval={0}
                      angle={-12}
                      textAnchor="end"
                      height={45}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#cbd5e1',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={42}>
                      {statusDistribution.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_CHART_COLORS[entry.name] || '#475569'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Section C: Deletion Due & Overdue Alerts */}
            <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-red-600" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Deletion Due & Overdue Alerts
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tracker')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Open Tracker <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {dueAlerts.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center rounded-md border border-slate-100 bg-slate-50/70 p-6 text-center">
                  <CheckCircle2 className="h-7 w-7 text-emerald-600 mb-2" />
                  <p className="text-sm font-medium text-slate-800">No Due or Overdue Websites</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    All pending sites are still within their 90-day monitoring window.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-y-auto max-h-64">
                  {dueAlerts.map((site) => (
                    <div
                      key={site.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onViewSite(site)}
                            className="text-sm font-medium text-slate-900 hover:underline truncate"
                          >
                            {site.domain_name}
                          </button>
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
              )}
            </div>
          </div>

          {/* Section B: Upcoming Deletions & Section D: Recent Records */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Upcoming Deletions (Next 15 Days)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Websites approaching the end of their 90-day waiting period
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tracker')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  View all
                </button>
              </div>

              {upcomingDeletions.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center bg-slate-50 rounded-md">
                  No websites entering deletion within the next 15 days.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {upcomingDeletions.map((site) => (
                    <div key={site.id} className="flex items-center justify-between py-2.5 gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onViewSite(site)}
                          className="text-sm font-medium text-slate-900 hover:underline truncate block"
                        >
                          {site.domain_name}
                        </button>
                        <span className="text-xs text-slate-500">
                          Ticket: {site.ticket || '—'} • Due {formatDate(site.deletion_due_date, dateFormat)}
                        </span>
                      </div>
                      <span className="shrink-0 rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
                        {formatDaysRemaining(site)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section D: Recent Records */}
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Recent Records</h2>
                  <p className="text-xs text-slate-500">
                    Recently added or updated website offboarding entries
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('sites')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  View table
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {recentRecords.map((site) => (
                  <div key={site.id} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onViewSite(site)}
                        className="text-sm font-medium text-slate-900 hover:underline truncate block"
                      >
                        {site.domain_name}
                      </button>
                      <span className="text-xs text-slate-500">
                        Created {formatDate(site.offboarding_creation_date, dateFormat)} • Ticket:{' '}
                        {site.ticket || '—'}
                      </span>
                    </div>
                    <NinetyDayBadge status={site.ninety_days_status} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Activity Log preview */}
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Recent Activity History</h2>
                <p className="text-xs text-slate-500">
                  Latest additions, edits, imports, deletion confirmations, and backups
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('backup-restore', { tab: 'activity' })}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Full log
              </button>
            </div>
            {recentLogs.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No activity logged yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-4 font-medium">Action</th>
                      <th className="py-2 pr-4 font-medium">Domain</th>
                      <th className="py-2 pr-4 font-medium">Details</th>
                      <th className="py-2 font-medium text-right">Date & Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentLogs.slice(0, 6).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-4 font-medium text-slate-800 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2 pr-4 text-slate-700 whitespace-nowrap">
                          {log.domain_name || '—'}
                        </td>
                        <td className="py-2 pr-4 text-slate-600">{log.details || '—'}</td>
                        <td className="py-2 text-slate-500 text-right whitespace-nowrap">
                          {formatTimestamp(log.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
