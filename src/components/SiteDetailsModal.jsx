import React from 'react';
import { ExternalLink, Pencil, Trash2, CheckCircle, X } from 'lucide-react';
import { apiClient } from '../api/client.js';
import { InfraBadge, NinetyDayBadge } from './StatusBadge.jsx';
import { formatDate, formatDaysRemaining, formatTimestamp } from '../utils/formatters.js';

export default function SiteDetailsModal({
  site,
  dateFormat,
  onClose,
  onEdit,
  onMarkDeleted,
  onDeleteRecord,
}) {
  if (!site) return null;

  const openUrl = (url) => {
    if (url) apiClient.openExternalUrl(url);
  };

  const UrlRow = ({ label, url }) => (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm border-b border-slate-100 last:border-0">
      <span className="text-slate-500 font-medium shrink-0">{label}</span>
      {url ? (
        <button
          type="button"
          onClick={() => openUrl(url)}
          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 hover:underline text-right break-all"
        >
          <span>{url}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </button>
      ) : (
        <span className="text-slate-400">—</span>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-white shadow-xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-semibold text-slate-900 truncate">{site.domain_name}</h2>
              <NinetyDayBadge status={site.ninety_days_status} />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Record #{site.id} • Ticket: {site.ticket || 'No ticket'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {/* 90-day tracking banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Creation Date
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {formatDate(site.offboarding_creation_date, dateFormat)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Deletion Due Date
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {formatDate(site.deletion_due_date, dateFormat)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Days Remaining
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {formatDaysRemaining(site)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Actual Deletion Date
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {site.actual_deletion_date ? formatDate(site.actual_deletion_date, dateFormat) : 'Not Deleted'}
              </div>
            </div>
          </div>

          {/* URLs & Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-md border border-slate-200 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                URLs & Ticket
              </h3>
              <UrlRow label="Live Site URL" url={site.live_site_url} />
              <UrlRow label="PROD URL" url={site.prod_url} />
              <UrlRow label="STAGE URL" url={site.stage_url} />
              <div className="flex items-center justify-between py-1.5 text-sm">
                <span className="text-slate-500 font-medium">Ticket</span>
                <span className="font-medium text-slate-900">{site.ticket || '—'}</span>
              </div>
            </div>

            <div className="rounded-md border border-slate-200 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                DNS, Infrastructure & Monitoring
              </h3>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Pointing to IDX</span>
                  <InfraBadge value={site.current_pointing_to_idx} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Cloudflare Plan</span>
                  <span className="font-medium text-slate-900">{site.cloudflare_plan}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Cloudflare Zone</span>
                  <InfraBadge value={site.cloudflare_zone} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Cloudflare DNS</span>
                  <InfraBadge value={site.cloudflare_dns} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Route53</span>
                  <InfraBadge value={site.route53} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">In Monitoring</span>
                  <InfraBadge value={site.in_monitoring} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Cloudflare DNS Backup</span>
                  <InfraBadge value={site.cloudflare_dns_backup} />
                </div>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="rounded-md border border-slate-200 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Notes
            </h3>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">
              {site.notes ? site.notes : 'No additional notes recorded.'}
            </p>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Created: {formatTimestamp(site.created_at)}</span>
            <span>Last Updated: {formatTimestamp(site.updated_at)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3 rounded-b-lg">
          <button
            type="button"
            onClick={() => onDeleteRecord(site)}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Delete Record
          </button>

          <div className="flex items-center gap-2">
            {!site.is_deleted && (
              <button
                type="button"
                onClick={() => onMarkDeleted(site)}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600 bg-emerald-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <CheckCircle className="h-4 w-4" />
                Mark as Deleted
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(site)}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              <Pencil className="h-4 w-4" />
              Edit Site
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
