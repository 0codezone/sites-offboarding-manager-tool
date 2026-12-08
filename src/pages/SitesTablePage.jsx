import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { InfraBadge, NinetyDayBadge } from '../components/StatusBadge.jsx';
import { apiClient } from '../api/client.js';
import {
  ENUM_OPTIONS,
  formatDate,
  formatDaysRemaining,
} from '../utils/formatters.js';

const COLUMNS = [
  { key: 'domain_name', label: 'Domain Name', sticky: true },
  { key: 'live_site_url', label: 'Live Site URL' },
  { key: 'prod_url', label: 'PROD URL' },
  { key: 'stage_url', label: 'STAGE URL' },
  { key: 'ticket', label: 'Ticket' },
  { key: 'offboarding_creation_date', label: 'Offboarding Creation Date' },
  { key: 'current_pointing_to_idx', label: 'Current Pointing to IDX' },
  { key: 'cloudflare_plan', label: 'Cloudflare Plan' },
  { key: 'cloudflare_zone', label: 'Cloudflare Zone' },
  { key: 'cloudflare_dns', label: 'Cloudflare DNS' },
  { key: 'route53', label: 'Route53' },
  { key: 'in_monitoring', label: 'In Monitoring' },
  { key: 'cloudflare_dns_backup', label: 'Cloudflare DNS Backup' },
  { key: 'deletion_due_date', label: 'Deletion Due Date' },
  { key: 'days_remaining', label: 'Days Remaining' },
  { key: 'ninety_days_status', label: '90 Days Status' },
  { key: 'actual_deletion_date', label: 'Actual Deletion Date' },
];

export default function SitesTablePage({
  sites = [],
  dateFormat,
  defaultPageSize = 25,
  initialFilters = null,
  onClearInitialFilters,
  onAddNew,
  onViewSite,
  onEditSite,
  onMarkDeleted,
  onDeleteRecord,
  onExportFiltered,
}) {
  const [search, setSearch] = useState(initialFilters?.search || '');
  const [cfPlan, setCfPlan] = useState(initialFilters?.cfPlan || 'ALL');
  const [cfZone, setCfZone] = useState(initialFilters?.cfZone || 'ALL');
  const [route53, setRoute53] = useState(initialFilters?.route53 || 'ALL');
  const [monitoring, setMonitoring] = useState(initialFilters?.monitoring || 'ALL');
  const [status, setStatus] = useState(initialFilters?.status || 'ALL');
  const [creationFrom, setCreationFrom] = useState('');
  const [creationTo, setCreationTo] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const [showFilters, setShowFilters] = useState(true);

  const [sortKey, setSortKey] = useState('updated_at');
  const [sortDir, setSortDir] = useState('desc');
  const [pageSize, setPageSize] = useState(Number(defaultPageSize) || 25);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPageSize(Number(defaultPageSize) || 25);
  }, [defaultPageSize]);

  useEffect(() => {
    if (initialFilters) {
      if (initialFilters.search !== undefined) setSearch(initialFilters.search);
      if (initialFilters.monitoring !== undefined) setMonitoring(initialFilters.monitoring);
      if (initialFilters.status !== undefined) setStatus(initialFilters.status);
      setPage(1);
      if (onClearInitialFilters) onClearInitialFilters();
    }
  }, [initialFilters, onClearInitialFilters]);

  const resetFilters = () => {
    setSearch('');
    setCfPlan('ALL');
    setCfZone('ALL');
    setRoute53('ALL');
    setMonitoring('ALL');
    setStatus('ALL');
    setCreationFrom('');
    setCreationTo('');
    setDueFrom('');
    setDueTo('');
    setPage(1);
  };

  const hasActiveFilters =
    search.trim() !== '' ||
    cfPlan !== 'ALL' ||
    cfZone !== 'ALL' ||
    route53 !== 'ALL' ||
    monitoring !== 'ALL' ||
    status !== 'ALL' ||
    creationFrom !== '' ||
    creationTo !== '' ||
    dueFrom !== '' ||
    dueTo !== '';

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = sites.filter((s) => {
      if (q) {
        const matchesQuery =
          (s.domain_name || '').toLowerCase().includes(q) ||
          (s.ticket || '').toLowerCase().includes(q) ||
          (s.live_site_url || '').toLowerCase().includes(q) ||
          (s.prod_url || '').toLowerCase().includes(q) ||
          (s.stage_url || '').toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      if (cfPlan !== 'ALL' && s.cloudflare_plan !== cfPlan) return false;
      if (cfZone !== 'ALL' && s.cloudflare_zone !== cfZone) return false;
      if (route53 !== 'ALL' && s.route53 !== route53) return false;
      if (monitoring !== 'ALL' && s.in_monitoring !== monitoring) return false;
      if (status !== 'ALL' && s.ninety_days_status !== status) return false;

      if (creationFrom && (s.offboarding_creation_date || '') < creationFrom) return false;
      if (creationTo && (s.offboarding_creation_date || '') > creationTo) return false;

      if (dueFrom && (s.deletion_due_date || '') < dueFrom) return false;
      if (dueTo && (s.deletion_due_date || '') > dueTo) return false;

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let va = a[sortKey];
      let vb = b[sortKey];

      if (sortKey === 'days_remaining') {
        const na = a.is_deleted ? 999999 : va ?? 999998;
        const nb = b.is_deleted ? 999999 : vb ?? 999998;
        return sortDir === 'asc' ? na - nb : nb - na;
      }

      const sa = String(va ?? '').toLowerCase();
      const sb = String(vb ?? '').toLowerCase();
      if (sa < sb) return sortDir === 'asc' ? -1 : 1;
      if (sa > sb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    return sorted;
  }, [
    sites,
    search,
    cfPlan,
    cfZone,
    route53,
    monitoring,
    status,
    creationFrom,
    creationTo,
    dueFrom,
    dueTo,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, safePage, pageSize]);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const renderSortIcon = (key) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 text-slate-400 shrink-0" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-slate-800 shrink-0" />
    ) : (
      <ArrowDown className="h-3 w-3 text-slate-800 shrink-0" />
    );
  };

  const openUrl = (url) => {
    if (url) apiClient.openExternalUrl(url);
  };

  const renderUrlCell = (url) => {
    if (!url) return <span className="text-slate-400">—</span>;
    return (
      <button
        type="button"
        onClick={() => openUrl(url)}
        title={url}
        className="inline-flex items-center gap-1 max-w-[200px] text-blue-600 hover:text-blue-800 hover:underline truncate"
      >
        <span className="truncate">{url}</span>
        <ExternalLink className="h-3 w-3 shrink-0" />
      </button>
    );
  };

  const selectClass =
    'rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-500 focus:outline-none';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">All Offboarding Sites</h1>
          <p className="text-sm text-slate-500">
            Showing {filteredAndSorted.length} of {sites.length} website record{sites.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Filter className="h-3.5 w-3.5" />
            {showFilters ? 'Hide Filters' : 'Show Filters'}
          </button>

          <button
            type="button"
            onClick={() => onExportFiltered(filteredAndSorted.map((s) => s.id))}
            disabled={filteredAndSorted.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export {hasActiveFilters ? 'Filtered' : 'All'} Excel
          </button>

          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add New Site
          </button>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by domain name, ticket number, or live URL..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2.5 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Cloudflare Plan</label>
              <select
                value={cfPlan}
                onChange={(e) => {
                  setCfPlan(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              >
                <option value="ALL">All Plans</option>
                {ENUM_OPTIONS.cloudflare_plan.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">CF Zone</label>
              <select
                value={cfZone}
                onChange={(e) => {
                  setCfZone(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              >
                <option value="ALL">All Zones</option>
                {ENUM_OPTIONS.cloudflare_zone.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Route53</label>
              <select
                value={route53}
                onChange={(e) => {
                  setRoute53(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              >
                <option value="ALL">All Route53</option>
                {ENUM_OPTIONS.route53.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Monitoring</label>
              <select
                value={monitoring}
                onChange={(e) => {
                  setMonitoring(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              >
                <option value="ALL">All</option>
                {ENUM_OPTIONS.in_monitoring.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">90-Day Status</label>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              >
                <option value="ALL">All Statuses</option>
                {ENUM_OPTIONS.ninety_days_status.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Created From</label>
              <input
                type="date"
                value={creationFrom}
                onChange={(e) => {
                  setCreationFrom(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Created To</label>
              <input
                type="date"
                value={creationTo}
                onChange={(e) => {
                  setCreationTo(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Due From</label>
              <input
                type="date"
                value={dueFrom}
                onChange={(e) => {
                  setDueFrom(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Due To</label>
              <input
                type="date"
                value={dueTo}
                onChange={(e) => {
                  setDueTo(e.target.value);
                  setPage(1);
                }}
                className={`${selectClass} w-full`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Spreadsheet Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="spreadsheet-scroll overflow-x-auto max-h-[calc(100vh-330px)]">
          <table className="min-w-max w-full border-collapse text-left text-xs">
            <thead className="bg-slate-100 sticky top-0 z-20 border-b border-slate-200">
              <tr>
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    className={`cursor-pointer select-none px-3 py-2.5 font-semibold text-slate-700 border-r border-slate-200 whitespace-nowrap hover:bg-slate-200/60 ${
                      col.sticky ? 'sticky left-0 z-30 bg-slate-100' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>{col.label}</span>
                      {renderSortIcon(col.key)}
                    </div>
                  </th>
                ))}
                <th className="sticky right-0 z-30 bg-slate-100 px-3 py-2.5 font-semibold text-slate-700 text-right border-l border-slate-200 whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length + 1} className="px-6 py-12 text-center text-sm text-slate-500">
                    {sites.length === 0
                      ? 'No offboarding sites in the database yet. Add a site or import an Excel sheet.'
                      : 'No websites match your current search or filter criteria.'}
                  </td>
                </tr>
              ) : (
                pageRows.map((site) => (
                  <tr
                    key={site.id}
                    className="group hover:bg-slate-50/90 transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 px-3 py-2 font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onViewSite(site)}
                        className="hover:underline text-left"
                      >
                        {site.domain_name}
                      </button>
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      {renderUrlCell(site.live_site_url)}
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      {renderUrlCell(site.prod_url)}
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      {renderUrlCell(site.stage_url)}
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap font-mono text-[11px] text-slate-700">
                      {site.ticket || '—'}
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap tabular-nums text-slate-700">
                      {formatDate(site.offboarding_creation_date, dateFormat)}
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      <InfraBadge value={site.current_pointing_to_idx} />
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap text-slate-700">
                      {site.cloudflare_plan || 'N/A'}
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      <InfraBadge value={site.cloudflare_zone} />
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      <InfraBadge value={site.cloudflare_dns} />
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      <InfraBadge value={site.route53} />
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      <InfraBadge value={site.in_monitoring} />
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      <InfraBadge value={site.cloudflare_dns_backup} />
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap tabular-nums text-slate-800 font-medium">
                      {formatDate(site.deletion_due_date, dateFormat)}
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap tabular-nums">
                      <span
                        className={
                          site.is_deleted
                            ? 'text-emerald-700 font-medium'
                            : site.days_remaining < 0
                              ? 'text-red-600 font-semibold'
                              : site.days_remaining === 0
                                ? 'text-orange-600 font-semibold'
                                : site.days_remaining <= 15
                                  ? 'text-amber-700 font-medium'
                                  : 'text-slate-600'
                        }
                      >
                        {formatDaysRemaining(site)}
                      </span>
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                      <NinetyDayBadge status={site.ninety_days_status} />
                    </td>
                    <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap tabular-nums text-slate-700">
                      {site.actual_deletion_date ? formatDate(site.actual_deletion_date, dateFormat) : '—'}
                    </td>
                    <td className="sticky right-0 z-10 bg-white group-hover:bg-slate-50 px-3 py-2 border-l border-slate-200 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="View Details"
                          onClick={() => onViewSite(site)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Edit Website"
                          onClick={() => onEditSite(site)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {!site.is_deleted && (
                          <button
                            type="button"
                            title="Mark as Deleted"
                            onClick={() => onMarkDeleted(site)}
                            className="rounded p-1 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-800"
                          >
                            <CheckCircle className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Delete Record"
                          onClick={() => onDeleteRecord(site)}
                          className="rounded p-1 text-red-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
            >
              {[10, 25, 50, 100, 250].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3">
            <span>
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
