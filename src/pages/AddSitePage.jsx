import React, { useState } from 'react';
import SiteForm from '../components/SiteForm.jsx';

export default function AddSitePage({
  dateFormat,
  todayISO,
  onCreateSite,
  onCancel,
}) {
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (form) => {
    setSubmitting(true);
    try {
      await onCreateSite(form);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Add New Offboarding Site</h1>
        <p className="text-sm text-slate-500">
          Record a website entering the 90-day offboarding lifecycle. The deletion due date is automatically calculated.
        </p>
      </div>

      <SiteForm
        dateFormat={dateFormat}
        todayISO={todayISO}
        submitLabel="Add Website Record"
        onSubmit={handleSubmit}
        onCancel={onCancel}
        submitting={submitting}
      />
    </div>
  );
}
