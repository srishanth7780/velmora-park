import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  UploadCloud,
  ScanLine,
  ShieldAlert,
  Download,
  RefreshCw,
  FileWarning,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api } from '../api/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx';
import { formatInr } from '../utils/currency.js';

export function AdminConsolePage({ activeEvent, onNotify, onInventoryChanged }) {
  const { user } = useAuth();
  const isGateOnly = user?.role === 'gate_staff';
  const [tab, setTab] = useState(isGateOnly ? 'scanner' : 'analytics');

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(activeEvent?._id || '');

  // Analytics state
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Streaming ETL Import state
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [importJobs, setImportJobs] = useState([]);
  const [errorReportPreview, setErrorReportPreview] = useState(null);

  // Gate Staff QR Scanner state
  const [qrInput, setQrInput] = useState('');
  const [gateName, setGateName] = useState('Gate A · North Turnstile');
  const [commitCheckIn, setCommitCheckIn] = useState(true);
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);

  // Audit Log state
  const [auditLogs, setAuditLogs] = useState([]);
  const [severityFilter, setSeverityFilter] = useState('');

  useEffect(() => {
    api
      .listEvents({ limit: 20 })
      .then((res) => {
        const list = res.data?.events || [];
        setEvents(list);
        if (!selectedEventId && list[0]?._id) {
          setSelectedEventId(list[0]._id);
        }
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadAnalytics = useCallback(async () => {
    if (!selectedEventId || isGateOnly) return;
    setLoadingAnalytics(true);
    try {
      const res = await api.getBoxOfficeAnalytics(selectedEventId);
      setAnalytics(res.data);
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Failed to load analytics.', 'error');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [selectedEventId, isGateOnly, onNotify]);

  const loadImportJobs = useCallback(async () => {
    if (isGateOnly) return;
    try {
      const res = await api.listImportJobs(selectedEventId || null);
      setImportJobs(res.data?.jobs || []);
    } catch {
      // ignore
    }
  }, [selectedEventId, isGateOnly]);

  const loadAuditLogs = useCallback(async () => {
    if (isGateOnly) return;
    try {
      const params = { limit: 40 };
      if (severityFilter) params.severity = severityFilter;
      const res = await api.listAuditLogs(params);
      setAuditLogs(res.data?.logs || []);
    } catch {
      // ignore
    }
  }, [severityFilter, isGateOnly]);

  useEffect(() => {
    if (tab === 'analytics') loadAnalytics();
    if (tab === 'imports') loadImportJobs();
    if (tab === 'audit') loadAuditLogs();
  }, [tab, selectedEventId, loadAnalytics, loadImportJobs, loadAuditLogs]);

  // Poll any active queued/processing import jobs every 1.5s
  useEffect(() => {
    const hasActive = importJobs.some((j) => j.status === 'queued' || j.status === 'processing');
    if (!hasActive) return undefined;
    const id = setInterval(() => {
      loadImportJobs();
    }, 1500);
    return () => clearInterval(id);
  }, [importJobs, loadImportJobs]);

  const handleUploadManifest = async (e) => {
    e.preventDefault();
    if (!selectedFile || !selectedEventId) {
      onNotify?.('Select an event and a CSV or NDJSON seat manifest file first.', 'error');
      return;
    }

    setUploading(true);
    setUploadPct(0);
    try {
      const res = await api.uploadManifest(selectedEventId, selectedFile, (ev) => {
        if (ev.total) setUploadPct(Math.round((ev.loaded / ev.total) * 100));
      });
      onNotify?.(
        `Manifest accepted (202). Streaming ETL job ${res.data.jobId.slice(-6)} queued!`,
        'success'
      );
      setSelectedFile(null);
      await loadImportJobs();
      onInventoryChanged?.();
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Manifest upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleViewDeadLetter = async (jobId) => {
    try {
      const text = await api.downloadImportErrors(jobId);
      const lines = text
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return { raw: l };
          }
        });
      setErrorReportPreview({ jobId, rows: lines });
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'No error report found.', 'error');
    }
  };

  const handleStreamExport = async (format) => {
    if (!selectedEventId) return;
    try {
      const blob = await api.exportSalesStream(selectedEventId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `velmora-sales-${selectedEventId}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify?.(`Streamed box-office sales export (${format.toUpperCase()}) downloaded.`, 'success');
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Export stream failed.', 'error');
    }
  };

  const handleVerifyQr = async (e) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setScanning(true);
    setScanResult(null);
    try {
      const res = await api.verifyTicket({
        qrPayload: qrInput.trim(),
        gateName,
        commitCheckIn,
      });
      setScanResult({ ok: true, ...res.data, message: res.message });
    } catch (err) {
      setScanResult({
        ok: false,
        admitted: false,
        message: err.response?.data?.message || 'Ticket rejected.',
        reason: err.response?.data?.data?.reason || err.response?.data?.data?.code || 'REJECTED',
      });
    } finally {
      setScanning(false);
    }
  };

  const tabs = [
    ...(!isGateOnly
      ? [
          { id: 'analytics', label: 'Box-Office Analytics', icon: BarChart3 },
          { id: 'imports', label: 'Streaming ETL & Exports', icon: UploadCloud },
        ]
      : []),
    { id: 'scanner', label: 'Gate-Staff QR Scanner', icon: ScanLine },
    ...(!isGateOnly ? [{ id: 'audit', label: 'Security Audit Logs', icon: ShieldAlert }] : []),
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold tracking-widest text-cyan-400 uppercase">
            Velmora Park Venue Operations
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Operations, Streaming ETL & Analytics Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-[#081024] px-3 py-2 text-xs font-medium text-white outline-none focus:border-cyan-400"
          >
            {events.map((ev) => (
              <option key={ev._id} value={ev._id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tab Strip */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/60 cyan-glow'
                  : 'border border-slate-800 bg-[#081024] text-slate-300 hover:border-slate-700'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BOX-OFFICE AGGREGATION ANALYTICS */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          {loadingAnalytics || !analytics ? (
            <LoadingSpinner label="Running MongoDB Aggregation Pipelines..." />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: 'Gross Revenue',
                    value: formatInr(analytics.summary.grossRevenue),
                    sub: `Net ${formatInr(analytics.summary.netTicketRevenue)} + Fees ${formatInr(analytics.summary.serviceFeeRevenue)}`,
                    accent: 'text-yellow-400',
                  },
                  {
                    label: 'Tickets Sold',
                    value: analytics.summary.ticketsSold.toLocaleString(),
                    sub: `${analytics.summary.confirmedOrders} confirmed orders · AOV ${formatInr(analytics.summary.averageOrderValue)}`,
                    accent: 'text-cyan-300',
                  },
                  {
                    label: 'Hold Conversion',
                    value: `${analytics.summary.conversionRatePct}%`,
                    sub: `Abandonment ${analytics.summary.holdAbandonmentRatePct}% · ${analytics.summary.activeHolds} live holds`,
                    accent: 'text-emerald-300',
                  },
                  {
                    label: 'Refunded Volume',
                    value: formatInr(analytics.summary.refundedRevenue),
                    sub: `${analytics.summary.refundedOrders} refunded order(s)`,
                    accent: 'text-rose-300',
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-2xl border border-slate-800 bg-[#081024] p-4 shadow-lg"
                  >
                    <p className="text-xs font-medium text-slate-400">{kpi.label}</p>
                    <p className={`mt-1 font-display text-2xl font-bold ${kpi.accent}`}>{kpi.value}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {/* Revenue by Tier */}
                <div className="rounded-2xl border border-slate-800 bg-[#081024] p-5">
                  <h3 className="font-display text-sm font-bold text-white">
                    Revenue by Stadium Tier ($unwind + $group)
                  </h3>
                  <div className="mt-4 space-y-3">
                    {analytics.revenueByTier.map((row) => {
                      const maxRev = Math.max(...analytics.revenueByTier.map((r) => r.revenue), 1);
                      const widthPct = Math.max(8, Math.round((row.revenue / maxRev) * 100));
                      return (
                        <div key={row.tier}>
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-200">
                              {row.tier} Tier ({row.ticketsSold} tickets · avg {formatInr(row.avgTicketPrice)})
                            </span>
                            <span className="font-display font-bold text-yellow-400">
                              {formatInr(row.revenue)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-yellow-400"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Price Buckets ($bucket) */}
                <div className="rounded-2xl border border-slate-800 bg-[#081024] p-5">
                  <h3 className="font-display text-sm font-bold text-white">
                    Inventory & Sales by Price Bucket ($bucket)
                  </h3>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-800 text-slate-400">
                        <tr>
                          <th className="py-2">Price Band</th>
                          <th className="py-2 text-right">Total</th>
                          <th className="py-2 text-right">Sold</th>
                          <th className="py-2 text-right">Open</th>
                          <th className="py-2 text-right">Avg Sightline</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {analytics.priceBuckets.map((b) => (
                          <tr key={String(b.bucketMin)}>
                            <td className="py-2 font-semibold text-cyan-300">
                              {typeof b.bucketMin === 'number' ? `${formatInr(b.bucketMin)}+` : b.bucketMin}
                            </td>
                            <td className="py-2 text-right text-slate-300">{b.totalSeats}</td>
                            <td className="py-2 text-right font-semibold text-yellow-400">{b.soldSeats}</td>
                            <td className="py-2 text-right text-emerald-300">{b.availableSeats}</td>
                            <td className="py-2 text-right text-slate-300">{b.avgSightline}/100</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Section Occupancy Heatmap */}
              <div className="rounded-2xl border border-slate-800 bg-[#081024] p-5">
                <h3 className="font-display text-sm font-bold text-white">
                  24-Section Live Occupancy Heatmap
                </h3>
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                  {analytics.occupancyHeatmap.map((sec) => {
                    const heatClass =
                      sec.occupancyPct >= 60
                        ? 'border-yellow-400/50 bg-yellow-500/15'
                        : sec.occupancyPct >= 20
                          ? 'border-cyan-400/40 bg-cyan-500/10'
                          : 'border-slate-800 bg-slate-900/70';
                    return (
                      <div key={sec.sectionCode} className={`rounded-xl border p-3 text-xs ${heatClass}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-white">{sec.sectionCode}</span>
                          <span className="font-mono text-[11px] font-bold text-cyan-300">
                            {sec.occupancyPct}%
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[10px] text-slate-400">{sec.tier} Tier</p>
                        <p className="mt-1 text-[10px] text-slate-300">
                          {sec.sold} sold · {sec.available} open
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: STREAMING CSV/NDJSON IMPORTER & CURSOR EXPORTS */}
      {tab === 'imports' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#081024] p-5">
            <h3 className="font-display text-base font-bold text-white">
              Streaming Seat-Manifest ETL Uploader
            </h3>
            <p className="text-xs text-slate-400">
              Upload up to 100MB CSV or NDJSON manifests (try{' '}
              <code className="rounded bg-slate-900 px-1 text-cyan-300">
                server/sample-data/velmora-10000-seats.csv
              </code>
              ). Processed via backpressure-safe 1,000-row <code className="text-cyan-300">bulkWrite</code> streams with dead-letter error capture.
            </p>

            <form onSubmit={handleUploadManifest} className="space-y-3">
              <input
                type="file"
                accept=".csv,.ndjson,.jsonl"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-dashed border-slate-700 bg-slate-950 p-3 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-cyan-200"
              />

              {uploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-cyan-300">
                    <span>Uploading manifest...</span>
                    <span>{uploadPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div className="h-full bg-cyan-400 transition-all" style={{ width: `${uploadPct}%` }} />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 py-2.5 font-display text-xs font-extrabold tracking-wider text-slate-950 uppercase hover:bg-yellow-300 disabled:opacity-40"
              >
                <UploadCloud className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Start Async Stream Ingestion (202)'}
              </button>
            </form>

            <div className="border-t border-slate-800 pt-4">
              <h4 className="font-display text-xs font-bold tracking-wider text-slate-300 uppercase">
                Streaming Box-Office Cursor Exports
              </h4>
              <p className="mt-1 text-[11px] text-slate-400">
                Streams directly from MongoDB <code>.lean().cursor()</code> to browser download.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => handleStreamExport('csv')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleStreamExport('ndjson')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/50"
                >
                  <Download className="h-3.5 w-3.5" /> Export NDJSON
                </button>
              </div>
            </div>
          </div>

          {/* Live ImportJob Polling Table */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#081024] p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Async ImportJob Queue & Dead-Letter Reports
              </h3>
              <button
                type="button"
                onClick={loadImportJobs}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-cyan-400"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>

            {importJobs.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No manifest import jobs yet. Upload the sample 10,000-seat CSV to watch real-time streaming ETL ingestion.
              </p>
            ) : (
              <div className="space-y-3">
                {importJobs.map((job) => (
                  <div
                    key={job._id}
                    className="rounded-xl border border-slate-800 bg-[#050914] p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display font-bold text-white">
                        {job.originalFilename} ({job.fileFormat.toUpperCase()})
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          job.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : job.status === 'failed'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-cyan-500/15 text-cyan-300'
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-300 sm:grid-cols-5">
                      <div>Total: <strong>{job.totalRows}</strong></div>
                      <div>Processed: <strong className="text-cyan-300">{job.processedRows}</strong></div>
                      <div>Inserted: <strong className="text-emerald-300">{job.insertedRows}</strong></div>
                      <div>Updated: <strong className="text-yellow-300">{job.updatedRows}</strong></div>
                      <div>Dead-Letter: <strong className="text-rose-300">{job.failedRows}</strong></div>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Duration: {job.durationMs ? `${job.durationMs} ms` : 'In progress...'}</span>
                      {job.failedRows > 0 && (
                        <button
                          type="button"
                          onClick={() => handleViewDeadLetter(job._id)}
                          className="inline-flex items-center gap-1 font-semibold text-rose-300 hover:text-rose-200"
                        >
                          <FileWarning className="h-3.5 w-3.5" /> Inspect Dead-Letter Errors ({job.failedRows})
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {errorReportPreview && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-200">
                    Dead-Letter Malformed Rows ({errorReportPreview.rows.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setErrorReportPreview(null)}
                    className="text-xs text-rose-300 underline"
                  >
                    Close
                  </button>
                </div>
                <div className="max-h-48 space-y-1.5 overflow-y-auto font-mono text-[11px] text-rose-100">
                  {errorReportPreview.rows.map((r, i) => (
                    <div key={i} className="rounded bg-black/40 p-2">
                      Row #{r.rowNumber}: {(r.errors || []).join('; ')}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GATE-STAFF QR TICKET SCANNER */}
      {tab === 'scanner' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleVerifyQr}
            className="space-y-4 rounded-2xl border border-slate-800 bg-[#081024] p-5"
          >
            <h3 className="font-display text-base font-bold text-white">
              Turnstile HMAC-SHA256 QR Scanner
            </h3>
            <p className="text-xs text-slate-400">
              Paste any ticket&apos;s QR payload (use &ldquo;Copy QR Payload&rdquo; from My Tickets) to verify cryptographic authenticity and check in the fan atomically.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300">Signed QR Payload</label>
              <textarea
                rows={4}
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Paste base64url.hmacHex payload here..."
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#050914] p-3 font-mono text-xs text-cyan-200 outline-none focus:border-cyan-400"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-300">Turnstile Gate</label>
                <input
                  type="text"
                  value={gateName}
                  onChange={(e) => setGateName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#050914] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={commitCheckIn}
                  onChange={(e) => setCommitCheckIn(e.target.checked)}
                  className="accent-cyan-400"
                />
                Mark ticket as USED on valid scan
              </label>
            </div>

            <button
              type="submit"
              disabled={scanning || !qrInput.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 py-2.5 font-display text-xs font-extrabold tracking-wider text-slate-950 uppercase hover:bg-yellow-300 disabled:opacity-40"
            >
              <ScanLine className="h-4 w-4" />
              {scanning ? 'Verifying Signature...' : 'Verify & Scan Ticket'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-800 bg-[#081024] p-5">
            <h3 className="font-display text-base font-bold text-white">Turnstile Verification Result</h3>
            {!scanResult ? (
              <p className="mt-6 text-center text-xs text-slate-500">
                Awaiting QR payload scan...
              </p>
            ) : (
              <div
                className={`mt-4 rounded-2xl border p-5 ${
                  scanResult.admitted
                    ? 'border-emerald-500/50 bg-emerald-950/40'
                    : 'border-rose-500/50 bg-rose-950/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  {scanResult.admitted ? (
                    <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                  ) : (
                    <XCircle className="h-8 w-8 text-rose-400" />
                  )}
                  <div>
                    <p className="font-display text-lg font-bold text-white">
                      {scanResult.admitted ? 'ENTRY GRANTED' : 'ENTRY DENIED'}
                    </p>
                    <p className="text-xs text-slate-200">{scanResult.message}</p>
                  </div>
                </div>
                {scanResult.ticket && (
                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-black/30 p-3 text-xs text-slate-200">
                    <div>Ticket: <strong>{scanResult.ticket.ticketCode}</strong></div>
                    <div>Seat: <strong className="text-yellow-400">{scanResult.ticket.seatKey}</strong></div>
                    <div>Holder: <strong>{scanResult.ticket.userId?.name || '-'}</strong></div>
                    <div>Status: <strong className="uppercase">{scanResult.ticket.status}</strong></div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SECURITY & TRANSACTION AUDIT LOGS */}
      {tab === 'audit' && (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#081024] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-white">
              Immutable Security & Transaction Audit Log
            </h3>
            <div className="flex items-center gap-2">
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#050914] px-3 py-1.5 text-xs text-white"
              >
                <option value="">All Severities</option>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
              <button
                type="button"
                onClick={loadAuditLogs}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-400"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reload
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Severity</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {auditLogs.map((log) => (
                  <tr key={log._id} className="align-top">
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          log.severity === 'high' || log.severity === 'critical'
                            ? 'bg-rose-500/20 text-rose-300'
                            : log.severity === 'warning'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-cyan-500/15 text-cyan-300'
                        }`}
                      >
                        {log.severity}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-white">{log.action}</td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      {log.actorEmail || log.actorRole || 'system'}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-400">
                      {JSON.stringify(log.metadata || {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
