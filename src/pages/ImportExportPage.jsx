import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { apiClient } from '../api/client.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { MAPPABLE_FIELDS, formatDate } from '../utils/formatters.js';

export default function ImportExportPage({
  sitesCount = 0,
  pendingCount = 0,
  deletedCount = 0,
  dateFormat,
  onImportComplete,
  onExportScope,
  notify,
}) {
  const [activeTab, setActiveTab] = useState('import');
  const [workbookMeta, setWorkbookMeta] = useState(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [columnMapping, setColumnMapping] = useState({});
  const [importMode, setImportMode] = useState('add_only');
  const [appendUnmappedToNotes, setAppendUnmappedToNotes] = useState(true);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [previewFilter, setPreviewFilter] = useState('all');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [lastImportResult, setLastImportResult] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const res = await apiClient.uploadAndParseExcel(file);
      setWorkbookMeta(res);
      const sheet = res.defaultSheet;
      setSelectedSheet(sheet);
      setColumnMapping(res.sheetsMeta[sheet]?.suggestedMapping || {});
      setLastImportResult(null);
      setPreviewFilter('all');
    } catch (err) {
      notify('error', err.message || 'Failed to read Excel file.');
    }
  };

  const handleSheetChange = (sheetName) => {
    setSelectedSheet(sheetName);
    setColumnMapping(workbookMeta?.sheetsMeta?.[sheetName]?.suggestedMapping || {});
    setPreviewFilter('all');
  };

  const handleMappingChange = (excelHeader, fieldKey) => {
    setColumnMapping((prev) => {
      const next = { ...prev };
      if (fieldKey) {
        for (const [k, v] of Object.entries(next)) {
          if (k !== excelHeader && v === fieldKey) {
            next[k] = '';
          }
        }
      }
      next[excelHeader] = fieldKey;
      return next;
    });
  };

  useEffect(() => {
    if (!workbookMeta || !selectedSheet) {
      setAnalysis(null);
      return;
    }

    let cancelled = false;
    setAnalyzing(true);
    apiClient
      .analyzeExcelImport({
        sessionId: workbookMeta.sessionId,
        sheetName: selectedSheet,
        columnMapping,
        importMode,
        appendUnmappedToNotes,
      })
      .then((res) => {
        if (!cancelled) setAnalysis(res);
      })
      .catch((err) => {
        if (!cancelled) notify('error', err.message || 'Failed to analyze Excel rows.');
      })
      .finally(() => {
        if (!cancelled) setAnalyzing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [workbookMeta, selectedSheet, columnMapping, importMode, appendUnmappedToNotes, notify]);

  const mappedFieldSet = new Set(Object.values(columnMapping).filter(Boolean));
  const missingRequiredMappings = [];
  if (!mappedFieldSet.has('domain_name')) missingRequiredMappings.push('Domain Name');
  if (!mappedFieldSet.has('offboarding_creation_date')) {
    missingRequiredMappings.push('Offboarding Creation Date');
  }

  const handleCommitImport = async () => {
    setCommitting(true);
    try {
      const res = await apiClient.commitExcelImport({
        sessionId: workbookMeta.sessionId,
        sheetName: selectedSheet,
        columnMapping,
        importMode,
        appendUnmappedToNotes,
      });
      setLastImportResult(res);
      setConfirmOpen(false);
      setWorkbookMeta(null);
      setAnalysis(null);
      await onImportComplete(res);
    } catch (err) {
      notify('error', err.message || 'Excel import failed.');
    } finally {
      setCommitting(false);
    }
  };

  const currentHeaders = workbookMeta?.sheetsMeta?.[selectedSheet]?.headers || [];
  const filteredPreviewRows = (analysis?.rows || []).filter((r) => {
    if (previewFilter === 'all') return true;
    if (previewFilter === 'valid') return r.action === 'insert' || r.action === 'update';
    if (previewFilter === 'invalid') return r.action === 'invalid';
    if (previewFilter === 'duplicates') {
      return r.action === 'skip_existing' || r.action === 'skip_duplicate_file' || r.action === 'update';
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleFileSelected}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Import & Export Excel</h1>
          <p className="text-sm text-slate-500">
            Import historical offboarding spreadsheets (.xlsx / .xls) or export live SQLite records to Excel.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'import'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Import Excel
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'export'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Export Excel
          </button>
        </div>
      </div>

      {activeTab === 'import' ? (
        <div className="space-y-5">
          {lastImportResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-sm text-emerald-900">
                <p className="font-semibold">Excel Import Completed</p>
                <p className="text-xs text-emerald-800 mt-1">
                  Added: <strong>{lastImportResult.inserted}</strong> • Updated:{' '}
                  <strong>{lastImportResult.updated}</strong> • Skipped:{' '}
                  <strong>{lastImportResult.skipped}</strong>
                </p>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {workbookMeta ? workbookMeta.fileName : 'Step 1: Choose Excel Spreadsheet'}
                </h2>
                <p className="text-xs text-slate-500">
                  {workbookMeta
                    ? `${workbookMeta.sheetNames.length} worksheet(s) detected • Active sheet: ${selectedSheet}`
                    : 'Supports .xlsx and .xls workbooks. Preview and column mapping happen before any data is saved.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 shrink-0"
            >
              <Upload className="h-4 w-4" />
              {workbookMeta ? 'Choose Another File' : 'Select Excel File'}
            </button>
          </div>

          {workbookMeta && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Step 2: Worksheet & Duplicate Handling
                  </h2>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Worksheet
                    </label>
                    <select
                      value={selectedSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {workbookMeta.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          {name} ({workbookMeta.sheetsMeta[name]?.totalRows || 0} rows)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Duplicate Domain Strategy (matched by normalized domain)
                    </label>
                    <div className="space-y-2 text-xs">
                      {[
                        {
                          id: 'add_only',
                          title: 'Add New Records Only',
                          desc: 'Inserts new domains and skips any domain already in SQLite.',
                        },
                        {
                          id: 'upsert',
                          title: 'Update Existing + Add New Records',
                          desc: 'Updates existing domains with spreadsheet values and inserts new domains.',
                        },
                        {
                          id: 'skip_duplicates',
                          title: 'Skip Duplicates',
                          desc: 'Skips duplicate domains in both SQLite and within the Excel sheet.',
                        },
                      ].map((mode) => (
                        <label
                          key={mode.id}
                          className={`flex items-start gap-2.5 rounded-md border p-2.5 cursor-pointer ${
                            importMode === mode.id
                              ? 'border-slate-900 bg-slate-50'
                              : 'border-slate-200 hover:bg-slate-50/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="importMode"
                            value={mode.id}
                            checked={importMode === mode.id}
                            onChange={(e) => setImportMode(e.target.value)}
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">{mode.title}</div>
                            <div className="text-slate-500">{mode.desc}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  {analysis?.unmappedHeaders?.length > 0 && (
                    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 space-y-2">
                      <div className="text-xs font-semibold text-amber-900">
                        Unmapped Columns Detected ({analysis.unmappedHeaders.length})
                      </div>
                      <p className="text-xs text-amber-800">
                        {analysis.unmappedHeaders.join(', ')}
                      </p>
                      <label className="flex items-center gap-2 text-xs text-amber-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={appendUnmappedToNotes}
                          onChange={(e) => setAppendUnmappedToNotes(e.target.checked)}
                        />
                        <span>Preserve unmapped column values inside Notes</span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Step 3: Column Mapping
                    </h2>
                    <p className="text-xs text-slate-500">
                      Review auto-detected column mappings from your Excel headers to database fields.
                    </p>
                  </div>

                  {missingRequiredMappings.length > 0 && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        Map required field(s): <strong>{missingRequiredMappings.join(', ')}</strong>
                      </span>
                    </div>
                  )}

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {currentHeaders.map((header) => (
                      <div
                        key={header}
                        className="flex items-center justify-between gap-4 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-slate-800 truncate">{header}</span>
                        <select
                          value={columnMapping[header] || ''}
                          onChange={(e) => handleMappingChange(header, e.target.value)}
                          className="w-60 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                        >
                          <option value="">— Unmapped —</option>
                          {MAPPABLE_FIELDS.map((f) => (
                            <option key={f.key} value={f.key}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {analysis && (
                <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Step 4: Import Preview & Validation
                      </h2>
                      <p className="text-xs text-slate-500">
                        {analyzing ? 'Analyzing rows...' : `Total rows parsed: ${analysis.summary.totalRows}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={previewFilter}
                        onChange={(e) => setPreviewFilter(e.target.value)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="all">All Rows ({analysis.rows.length})</option>
                        <option value="valid">
                          Ready to Import ({analysis.summary.newCount + analysis.summary.toUpdateCount})
                        </option>
                        <option value="duplicates">
                          Duplicates / Existing ({analysis.summary.existingCount + analysis.summary.duplicateInFileCount})
                        </option>
                        <option value="invalid">Invalid Rows ({analysis.summary.invalidCount})</option>
                      </select>

                      <button
                        type="button"
                        disabled={
                          missingRequiredMappings.length > 0 ||
                          analysis.summary.newCount + analysis.summary.toUpdateCount === 0
                        }
                        onClick={() => setConfirmOpen(true)}
                        className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        Review & Commit Import
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="rounded border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">New Records</div>
                      <div className="text-lg font-semibold text-emerald-700">
                        {analysis.summary.newCount}
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Existing in DB</div>
                      <div className="text-lg font-semibold text-slate-800">
                        {analysis.summary.existingCount}
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Will Update</div>
                      <div className="text-lg font-semibold text-blue-700">
                        {analysis.summary.toUpdateCount}
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Skipped Rows</div>
                      <div className="text-lg font-semibold text-amber-700">
                        {analysis.summary.skippedCount}
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Invalid Rows</div>
                      <div className="text-lg font-semibold text-red-600">
                        {analysis.summary.invalidCount}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-80 border border-slate-200 rounded-md">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100 sticky top-0 border-b border-slate-200 text-slate-700">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Row</th>
                          <th className="px-3 py-2 font-semibold">Import Action</th>
                          <th className="px-3 py-2 font-semibold">Domain Name</th>
                          <th className="px-3 py-2 font-semibold">Ticket</th>
                          <th className="px-3 py-2 font-semibold">Creation Date</th>
                          <th className="px-3 py-2 font-semibold">90-Day Due</th>
                          <th className="px-3 py-2 font-semibold">Validation / Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPreviewRows.slice(0, 200).map((r) => {
                          const badgeCls =
                            r.action === 'insert'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : r.action === 'update'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : r.action === 'invalid'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200';
                          const actionLabel =
                            r.action === 'insert'
                              ? 'New'
                              : r.action === 'update'
                                ? 'Update'
                                : r.action === 'invalid'
                                  ? 'Invalid'
                                  : 'Skip';

                          return (
                            <tr key={r.excelRowNumber} className="hover:bg-slate-50">
                              <td className="px-3 py-2 tabular-nums text-slate-500">
                                {r.excelRowNumber}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-medium ${badgeCls}`}
                                >
                                  {actionLabel}
                                </span>
                              </td>
                              <td className="px-3 py-2 font-medium text-slate-900">
                                {r.data.domain_name || '—'}
                              </td>
                              <td className="px-3 py-2 text-slate-700">{r.data.ticket || '—'}</td>
                              <td className="px-3 py-2 tabular-nums text-slate-700">
                                {r.data.offboarding_creation_date
                                  ? formatDate(r.data.offboarding_creation_date, dateFormat)
                                  : '—'}
                              </td>
                              <td className="px-3 py-2 tabular-nums text-slate-700">
                                {r.computed.deletion_due_date
                                  ? formatDate(r.computed.deletion_due_date, dateFormat)
                                  : '—'}
                              </td>
                              <td className="px-3 py-2 text-slate-600">{r.reason}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Export All Websites</h2>
              <p className="text-xs text-slate-500 mt-1">
                Download a complete Excel workbook of all {sitesCount} records including calculated 90-day due dates and statuses.
              </p>
            </div>
            <button
              type="button"
              disabled={sitesCount === 0}
              onClick={() => onExportScope('all')}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Export All ({sitesCount})
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Export Pending Deletion</h2>
              <p className="text-xs text-slate-500 mt-1">
                Export all {pendingCount} websites that are still pending 90-day monitoring, upcoming, due, or overdue.
              </p>
            </div>
            <button
              type="button"
              disabled={pendingCount === 0}
              onClick={() => onExportScope('pending_deletion')}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Export Pending ({pendingCount})
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Export Deleted Websites</h2>
              <p className="text-xs text-slate-500 mt-1">
                Export all {deletedCount} websites confirmed as deleted with their actual deletion dates.
              </p>
            </div>
            <button
              type="button"
              disabled={deletedCount === 0}
              onClick={() => onExportScope('deleted')}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Export Deleted ({deletedCount})
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Excel Import"
        message="Please verify the import summary below before writing records to the local SQLite database."
        variant="primary"
        confirmLabel="Confirm Import"
        loading={committing}
        details={
          analysis
            ? [
                { label: 'Worksheet', value: selectedSheet },
                { label: 'New Records to Add', value: String(analysis.summary.newCount) },
                { label: 'Existing Records in DB', value: String(analysis.summary.existingCount) },
                { label: 'Records to Update', value: String(analysis.summary.toUpdateCount) },
                {
                  label: 'Skipped / Invalid Rows',
                  value: String(analysis.summary.skippedCount + analysis.summary.invalidCount),
                },
              ]
            : []
        }
        onConfirm={handleCommitImport}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
