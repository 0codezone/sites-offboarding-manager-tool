import React, { useEffect, useState } from 'react';
import { CalendarClock, Save } from 'lucide-react';
import { ENUM_OPTIONS, add90DaysPreview, formatDate } from '../utils/formatters.js';

const EMPTY_FORM = {
  domain_name: '',
  live_site_url: '',
  prod_url: '',
  stage_url: '',
  ticket: '',
  offboarding_creation_date: '',
  current_pointing_to_idx: 'Unknown',
  cloudflare_plan: 'N/A',
  cloudflare_zone: 'N/A',
  cloudflare_dns: 'N/A',
  route53: 'N/A',
  in_monitoring: 'Yes',
  cloudflare_dns_backup: 'Pending',
  notes: '',
};

export default function SiteForm({
  initialData = null,
  dateFormat = 'DD MMM YYYY',
  todayISO = '',
  submitLabel = 'Save Website',
  onSubmit,
  onCancel,
  submitting = false,
}) {
  const [form, setForm] = useState(() =>
    initialData
      ? {
          domain_name: initialData.domain_name || '',
          live_site_url: initialData.live_site_url || '',
          prod_url: initialData.prod_url || '',
          stage_url: initialData.stage_url || '',
          ticket: initialData.ticket || '',
          offboarding_creation_date: initialData.offboarding_creation_date || '',
          current_pointing_to_idx: initialData.current_pointing_to_idx || 'Unknown',
          cloudflare_plan: initialData.cloudflare_plan || 'N/A',
          cloudflare_zone: initialData.cloudflare_zone || 'N/A',
          cloudflare_dns: initialData.cloudflare_dns || 'N/A',
          route53: initialData.route53 || 'N/A',
          in_monitoring: initialData.in_monitoring || 'Yes',
          cloudflare_dns_backup: initialData.cloudflare_dns_backup || 'Pending',
          notes: initialData.notes || '',
        }
      : { ...EMPTY_FORM, offboarding_creation_date: todayISO || '' }
  );

  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (initialData) {
      setForm({
        domain_name: initialData.domain_name || '',
        live_site_url: initialData.live_site_url || '',
        prod_url: initialData.prod_url || '',
        stage_url: initialData.stage_url || '',
        ticket: initialData.ticket || '',
        offboarding_creation_date: initialData.offboarding_creation_date || '',
        current_pointing_to_idx: initialData.current_pointing_to_idx || 'Unknown',
        cloudflare_plan: initialData.cloudflare_plan || 'N/A',
        cloudflare_zone: initialData.cloudflare_zone || 'N/A',
        cloudflare_dns: initialData.cloudflare_dns || 'N/A',
        route53: initialData.route53 || 'N/A',
        in_monitoring: initialData.in_monitoring || 'Yes',
        cloudflare_dns_backup: initialData.cloudflare_dns_backup || 'Pending',
        notes: initialData.notes || '',
      });
    }
  }, [initialData]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const previewDueDate = add90DaysPreview(form.offboarding_creation_date);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.domain_name.trim()) {
      nextErrors.domain_name = 'Domain Name is required.';
    }
    if (!form.offboarding_creation_date) {
      nextErrors.offboarding_creation_date = 'Offboarding Creation Date is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    await onSubmit(form);
    if (!initialData) {
      setForm({ ...EMPTY_FORM, offboarding_creation_date: todayISO || '' });
    }
  };

  const inputClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500';
  const labelClass = 'block text-xs font-medium text-slate-700 mb-1';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Section A: Basic Details */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">Section A: Basic Details</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Domain Name and Offboarding Creation Date are required. Optional URLs can remain blank.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>
              Domain Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="example.com"
              value={form.domain_name}
              onChange={(e) => setField('domain_name', e.target.value)}
              className={`${inputClass} ${errors.domain_name ? 'border-red-400' : ''}`}
            />
            {errors.domain_name && (
              <p className="mt-1 text-xs text-red-600">{errors.domain_name}</p>
            )}
          </div>

          <div>
            <label className={labelClass}>Ticket Number</label>
            <input
              type="text"
              placeholder="JIRA-1234 / INC009812"
              value={form.ticket}
              onChange={(e) => setField('ticket', e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>
              Offboarding Creation Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={form.offboarding_creation_date}
              onChange={(e) => setField('offboarding_creation_date', e.target.value)}
              className={`${inputClass} ${errors.offboarding_creation_date ? 'border-red-400' : ''}`}
            />
            {errors.offboarding_creation_date && (
              <p className="mt-1 text-xs text-red-600">{errors.offboarding_creation_date}</p>
            )}
          </div>

          <div>
            <label className={labelClass}>Live Site URL</label>
            <input
              type="text"
              placeholder="https://www.example.com"
              value={form.live_site_url}
              onChange={(e) => setField('live_site_url', e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>PROD URL</label>
            <input
              type="text"
              placeholder="https://prod.example.com"
              value={form.prod_url}
              onChange={(e) => setField('prod_url', e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>STAGE URL</label>
            <input
              type="text"
              placeholder="https://stage.example.com"
              value={form.stage_url}
              onChange={(e) => setField('stage_url', e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {previewDueDate && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
            <CalendarClock className="h-4 w-4 text-slate-500 shrink-0" />
            <span>
              Calculated 90-Day Deletion Due Date:{' '}
              <strong className="text-slate-900">{formatDate(previewDueDate, dateFormat)}</strong>{' '}
              ({previewDueDate})
            </span>
          </div>
        )}
      </div>

      {/* Section B: DNS & Infrastructure */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">Section B: DNS & Infrastructure</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Track IDX pointing, Cloudflare configuration, and AWS Route53 state.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className={labelClass}>Current Pointing to IDX</label>
            <select
              value={form.current_pointing_to_idx}
              onChange={(e) => setField('current_pointing_to_idx', e.target.value)}
              className={inputClass}
            >
              {ENUM_OPTIONS.current_pointing_to_idx.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Cloudflare Plan</label>
            <select
              value={form.cloudflare_plan}
              onChange={(e) => setField('cloudflare_plan', e.target.value)}
              className={inputClass}
            >
              {ENUM_OPTIONS.cloudflare_plan.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Cloudflare Zone</label>
            <select
              value={form.cloudflare_zone}
              onChange={(e) => setField('cloudflare_zone', e.target.value)}
              className={inputClass}
            >
              {ENUM_OPTIONS.cloudflare_zone.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Cloudflare DNS</label>
            <select
              value={form.cloudflare_dns}
              onChange={(e) => setField('cloudflare_dns', e.target.value)}
              className={inputClass}
            >
              {ENUM_OPTIONS.cloudflare_dns.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Route53</label>
            <select
              value={form.route53}
              onChange={(e) => setField('route53', e.target.value)}
              className={inputClass}
            >
              {ENUM_OPTIONS.route53.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section C: Monitoring & Backup */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">Section C: Monitoring & Backup</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Track active monitoring state, DNS backup completion, and additional remarks.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>In Monitoring</label>
            <select
              value={form.in_monitoring}
              onChange={(e) => setField('in_monitoring', e.target.value)}
              className={inputClass}
            >
              {ENUM_OPTIONS.in_monitoring.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Cloudflare DNS Backup</label>
            <select
              value={form.cloudflare_dns_backup}
              onChange={(e) => setField('cloudflare_dns_backup', e.target.value)}
              className={inputClass}
            >
              {ENUM_OPTIONS.cloudflare_dns_backup.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className={labelClass}>Notes</label>
            <textarea
              rows={3}
              placeholder="Optional infrastructure context, stakeholder sign-off, or DNS record details..."
              value={form.notes}
              onChange={(e) => setField('notes', e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
