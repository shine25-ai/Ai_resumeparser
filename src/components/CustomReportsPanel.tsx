import { useCallback, useEffect, useState } from "react";
import { Bookmark, Download, FolderOpen, Loader2, Play, Trash2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { JobOpening } from "../utils/jobsApi";
import {
  deleteSavedReport,
  listSavedReports,
  runCustomReport,
  saveCustomReport,
  type CustomReportDimension,
  type CustomReportMetric,
  type CustomReportRequest,
  type CustomReportResult,
  type SavedReport,
} from "../utils/customReportsApi";
import { useFeedback } from "./ui/Feedback";

export interface RecruiterOption {
  id: string;
  name: string;
}

const DIMENSIONS: { value: CustomReportDimension; label: string }[] = [
  { value: "stage", label: "Stage" },
  { value: "source", label: "Source" },
  { value: "department", label: "Department" },
  { value: "job", label: "Job Opening" },
  { value: "recruiter", label: "Recruiter" },
  { value: "month", label: "Month" },
];

const METRICS: { value: CustomReportMetric; label: string }[] = [
  { value: "applications", label: "Applications" },
  { value: "hires", label: "Hires" },
  { value: "interviews", label: "Interviews" },
];

const isoDaysAgo = (daysAgo: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
};

const csvEscape = (v: string | number): string => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default function CustomReportsPanel({
  jobs,
  departments,
  recruiters,
}: {
  jobs: JobOpening[];
  departments: string[];
  recruiters: RecruiterOption[];
}) {
  const { toast, confirm } = useFeedback();

  const [dimension, setDimension] = useState<CustomReportDimension>("stage");
  const [metric, setMetric] = useState<CustomReportMetric>("applications");
  const [dateFrom, setDateFrom] = useState<string>(() => isoDaysAgo(90));
  const [dateTo, setDateTo] = useState<string>(() => isoDaysAgo(0));
  const [department, setDepartment] = useState<string>("all");
  const [jobId, setJobId] = useState<string>("all");
  const [recruiterId, setRecruiterId] = useState<string>("all");

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CustomReportResult | null>(null);

  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [reportName, setReportName] = useState("");
  const [saving, setSaving] = useState(false);

  const buildConfig = useCallback(
    (): CustomReportRequest => ({
      dimension,
      metric,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      filters: {
        ...(department !== "all" ? { department } : {}),
        ...(jobId !== "all" ? { job_id: jobId } : {}),
        ...(recruiterId !== "all" ? { recruiter_id: recruiterId } : {}),
      },
    }),
    [dimension, metric, dateFrom, dateTo, department, jobId, recruiterId],
  );

  const executeReport = useCallback(
    async (config: CustomReportRequest) => {
      setRunning(true);
      try {
        const res = await runCustomReport(config);
        setResult(res);
      } catch (err) {
        toast(err instanceof Error ? err.message : "Failed to run report", "error");
      } finally {
        setRunning(false);
      }
    },
    [toast],
  );

  const loadSaved = useCallback(async () => {
    setLoadingSaved(true);
    try {
      setSavedReports(await listSavedReports());
    } catch {
      setSavedReports([]);
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  useEffect(() => {
    loadSaved();
    executeReport({
      dimension: "stage",
      metric: "applications",
      date_from: isoDaysAgo(90),
      date_to: isoDaysAgo(0),
      filters: {},
    });
  }, [loadSaved, executeReport]);

  const handleSave = async () => {
    if (!reportName.trim()) {
      toast("Enter a name for this report.", "error");
      return;
    }
    setSaving(true);
    try {
      await saveCustomReport(reportName.trim(), buildConfig());
      toast("Report saved.", "success");
      setReportName("");
      await loadSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save report", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSaved = (saved: SavedReport) => {
    const c = saved.config;
    setDimension(c.dimension);
    setMetric(c.metric);
    setDateFrom(c.date_from || isoDaysAgo(90));
    setDateTo(c.date_to || isoDaysAgo(0));
    setDepartment(c.filters?.department || "all");
    setJobId(c.filters?.job_id || "all");
    setRecruiterId(c.filters?.recruiter_id || "all");
    executeReport(c);
  };

  const handleDeleteSaved = async (saved: SavedReport) => {
    const ok = await confirm({
      title: "Delete saved report?",
      message: `Delete "${saved.name}"?`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteSavedReport(saved.id);
      toast("Saved report deleted.", "info");
      await loadSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete report", "error");
    }
  };

  const handleExportCsv = () => {
    if (!result) return;
    const dimLabel = DIMENSIONS.find((d) => d.value === result.dimension)?.label || result.dimension;
    const metLabel = METRICS.find((m) => m.value === result.metric)?.label || result.metric;
    const lines = [
      [dimLabel, metLabel, "Share %"].map(csvEscape).join(","),
      ...result.rows.map((r) => {
        const share = result.total > 0 ? `${Math.round((r.value / result.total) * 1000) / 10}%` : "0%";
        return [r.label, r.value, share].map(csvEscape).join(",");
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `custom_report_${result.dimension}_${result.metric}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const dimLabel = DIMENSIONS.find((d) => d.value === (result?.dimension || dimension))?.label || "Dimension";
  const metLabel = METRICS.find((m) => m.value === (result?.metric || metric))?.label || "Value";

  return (
    <div className="space-y-5">
      {/* Builder Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Custom Report Builder</h2>
            <p className="text-xs text-slate-500">
              Choose a grouping dimension, metric, date range, and optional filters.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => executeReport(buildConfig())}
              disabled={running}
              className="flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              Run Report
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!result || result.rows.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Group By</label>
            <select
              aria-label="Report Dimension"
              value={dimension}
              onChange={(e) => setDimension(e.target.value as CustomReportDimension)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-800"
            >
              {DIMENSIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Metric</label>
            <select
              aria-label="Report Metric"
              value={metric}
              onChange={(e) => setMetric(e.target.value as CustomReportMetric)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-800"
            >
              {METRICS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">From Date</label>
            <input
              type="date"
              aria-label="From Date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">To Date</label>
            <input
              type="date"
              aria-label="To Date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Department</label>
            <select
              aria-label="Custom Filter Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-800"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Job Opening</label>
            <select
              aria-label="Custom Filter Job"
              value={jobId}
              onChange={(e) => setJobId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-800"
            >
              <option value="all">All Jobs</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Recruiter</label>
            <select
              aria-label="Custom Filter Recruiter"
              value={recruiterId}
              onChange={(e) => setRecruiterId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-800"
            >
              <option value="all">All Recruiters</option>
              {recruiters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Save bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <input
            type="text"
            value={reportName}
            onChange={(e) => setReportName(e.target.value)}
            placeholder="Name this report to save it..."
            className="flex-1 min-w-[220px] max-w-sm rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800"
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !reportName.trim()}
            className="flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 px-3 py-1.5 text-xs font-semibold text-teal-800 disabled:opacity-40 cursor-pointer"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Bookmark size={13} />}
            Save Report
          </button>
        </div>
      </div>

      {/* Results: Chart + Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              {metLabel} by {dimLabel}
            </h3>
            {result && (
              <span className="text-xs font-semibold text-slate-500">
                Total: <strong className="text-slate-900">{result.total.toLocaleString()}</strong>
              </span>
            )}
          </div>

          {!result || result.rows.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              {running ? "Running report..." : "No matching records found for the selected filters."}
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result.rows} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tickLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis allowDecimals={false} tickLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="value" fill="#0d9488" radius={[4, 4, 0, 0]} name={metLabel} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Breakdown Table</h3>
          {!result || result.rows.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">No rows to display.</p>
          ) : (
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-100 text-slate-500 font-semibold">
                  <tr>
                    <th className="pb-2">{dimLabel}</th>
                    <th className="pb-2 text-right">{metLabel}</th>
                    <th className="pb-2 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.rows.map((r) => {
                    const share = result.total > 0 ? Math.round((r.value / result.total) * 1000) / 10 : 0;
                    return (
                      <tr key={r.label} className="hover:bg-slate-50/70">
                        <td className="py-2 font-semibold text-slate-800">{r.label}</td>
                        <td className="py-2 text-right font-bold text-slate-900">{r.value.toLocaleString()}</td>
                        <td className="py-2 text-right text-slate-500">{share}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Saved Reports */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Saved Reports</h3>
          {loadingSaved && <Loader2 size={14} className="animate-spin text-slate-400" />}
        </div>

        {savedReports.length === 0 ? (
          <p className="text-xs text-slate-400">No saved reports yet. Configure a report above and click Save Report.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedReports.map((sr) => (
              <div
                key={sr.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{sr.name}</div>
                  <div className="text-[11px] text-slate-500 capitalize">
                    {sr.config.metric} by {sr.config.dimension}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {sr.created_by?.name || "Team"} · {sr.created_at?.slice(0, 10)}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenSaved(sr)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer"
                  >
                    <FolderOpen size={12} /> Open
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(sr)}
                    aria-label={`Delete ${sr.name}`}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
