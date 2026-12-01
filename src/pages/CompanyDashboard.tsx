import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase,
  Users,
  Inbox,
  Calendar,
  CheckCircle,
  Clock,
  Plus,
  Star,
  Loader2,
  RefreshCw,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  fetchCompanyDashboard,
  type CompanyDashboardData,
} from "../utils/analyticsApi";
import {
  getDashboardDistributions,
  getDashboardPipeline,
  type DashboardFilterQuery,
} from "../utils/Api";
import { allowed, getStoredUser } from "../components/shell/navigation";
import CandidateMixCard, { type DistributionSlice } from "../components/dashboard/CandidateMixCard";

function renderChangePct(pct: number | null | undefined, invertPositive = false) {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return null;
  const isPositive = invertPositive ? pct <= 0 : pct >= 0;
  const colorClass = pct === 0 ? "text-slate-500" : isPositive ? "text-emerald-600" : "text-rose-600";
  const prefix = pct > 0 ? "+" : "";
  return (
    <div className={`flex items-center gap-1 text-[11px] font-semibold mt-2 ${colorClass}`}>
      {pct < 0 ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
      <span>
        {prefix}
        {pct}%
      </span>
    </div>
  );
}

function buildDistributionQuery(rangeDays: number): DashboardFilterQuery {
  const tzOffset = new Date().getTimezoneOffset();
  if (rangeDays === 7) return { dateRange: "7d", tzOffset };
  if (rangeDays === 30) return { dateRange: "30d", tzOffset };
  if (rangeDays === 90) return { dateRange: "90d", tzOffset };
  const end = new Date();
  const start = new Date(end.getTime() - rangeDays * 86_400_000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { dateRange: "custom", startDate: fmt(start), endDate: fmt(end), tzOffset };
}

export default function CompanyDashboard() {
  const navigate = useNavigate();
  const [days, setDays] = useState<number>(30);
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<CompanyDashboardData | null>(null);
  const [statusMix, setStatusMix] = useState<DistributionSlice[]>([]);
  const [seniorityMix, setSeniorityMix] = useState<DistributionSlice[]>([]);
  const [domainMix, setDomainMix] = useState<DistributionSlice[]>([]);
  const [mixLoading, setMixLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const currentUser = getStoredUser();
  const userCompany = currentUser?.company_name || "";
  const canCreateJob = allowed(currentUser, "jobs:create");

  const loadData = async (rangeDays: number) => {
    setLoading(true);
    setMixLoading(true);
    setError(null);
    const distQuery = buildDistributionQuery(rangeDays);
    const [dashRes, distRes, pipeRes] = await Promise.allSettled([
      fetchCompanyDashboard(rangeDays),
      getDashboardDistributions(distQuery),
      getDashboardPipeline(distQuery),
    ]);

    if (dashRes.status === "fulfilled") {
      setData(dashRes.value);
    } else {
      setError((dashRes.reason as any)?.message || "Failed to load company dashboard");
    }

    if (distRes.status === "fulfilled") {
      const d = distRes.value || {};
      setSeniorityMix(Array.isArray(d.seniorityDistribution) ? d.seniorityDistribution : []);
      setDomainMix(Array.isArray(d.domainDistribution) ? d.domainDistribution : []);
      const inlineStatus = d.statusData || d.statusDistribution;
      if (Array.isArray(inlineStatus)) {
        setStatusMix(inlineStatus);
      } else if (pipeRes.status === "fulfilled") {
        setStatusMix(Array.isArray(pipeRes.value?.statusData) ? pipeRes.value.statusData : []);
      } else {
        setStatusMix([]);
      }
    } else {
      setSeniorityMix([]);
      setDomainMix([]);
      if (pipeRes.status === "fulfilled") {
        setStatusMix(Array.isArray(pipeRes.value?.statusData) ? pipeRes.value.statusData : []);
      } else {
        setStatusMix([]);
      }
    }

    setLoading(false);
    setMixLoading(false);
  };

  useEffect(() => {
    loadData(days);
  }, [days]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[480px] gap-3">
        <Loader2 className="animate-spin text-teal-600" size={32} />
        <p className="text-sm text-slate-500 font-medium">Loading company dashboard...</p>
      </div>
    );
  }

  const kpis = data?.kpis;

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 pb-12 font-sans text-slate-900">
      {/* ── Top Header ───────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Company Dashboard{userCompany ? ` – ${userCompany}` : ""}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Recruitment overview, hiring progress and key metrics
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
            <Calendar size={15} className="text-slate-500" />
            <select
              aria-label="Company Date Range"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="text-xs font-semibold text-slate-700 bg-transparent outline-hidden cursor-pointer"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={365}>Last 12 Months</option>
            </select>
          </div>

          {canCreateJob && (
            <button
              onClick={() => navigate("/job-openings/new")}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Plus size={15} />
              <span>Create Job Opening</span>
            </button>
          )}

          <button
            onClick={() => loadData(days)}
            title="Refresh metrics"
            className="p-2 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg shadow-xs hover:bg-slate-50 transition"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium">
          {error}
        </div>
      )}

      {/* ── Row 1: 6 KPI Cards ────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Card 1: Active Jobs */}
        <div className="bg-white rounded-xl border border-blue-100 p-4 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Active Jobs</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Briefcase size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">
            {kpis?.active_jobs?.value != null ? kpis.active_jobs.value.toLocaleString() : "—"}
          </div>
          {renderChangePct(kpis?.active_jobs?.change_pct)}
        </div>

        {/* Card 2: Total Candidates */}
        <div className="bg-white rounded-xl border border-purple-100 p-4 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Total Candidates</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <Users size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">
            {kpis?.total_candidates?.value != null ? kpis.total_candidates.value.toLocaleString() : "—"}
          </div>
          {renderChangePct(kpis?.total_candidates?.change_pct)}
        </div>

        {/* Card 3: New Applications */}
        <div className="bg-white rounded-xl border border-orange-100 p-4 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">New Applications</span>
            <div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center text-orange-600">
              <Inbox size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">
            {kpis?.new_applications?.value != null ? kpis.new_applications.value.toLocaleString() : "—"}
          </div>
          {renderChangePct(kpis?.new_applications?.change_pct)}
        </div>

        {/* Card 4: Interviews */}
        <div className="bg-white rounded-xl border border-blue-100 p-4 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Interviews</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Calendar size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">
            {kpis?.interviews?.value != null ? kpis.interviews.value.toLocaleString() : "—"}
          </div>
          {renderChangePct(kpis?.interviews?.change_pct)}
        </div>

        {/* Card 5: Hires (Selected) */}
        <div className="bg-white rounded-xl border border-green-100 p-4 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Hires (Selected)</span>
            <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center text-green-600">
              <CheckCircle size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">
            {kpis?.hires?.value != null ? kpis.hires.value.toLocaleString() : "—"}
          </div>
          {renderChangePct(kpis?.hires?.change_pct)}
        </div>

        {/* Card 6: Avg. Time to Hire */}
        <div className="bg-white rounded-xl border border-purple-100 p-4 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Avg. Time to Hire</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <Clock size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">
            {kpis?.avg_time_to_hire?.value_days != null ? `${kpis.avg_time_to_hire.value_days} Days` : "—"}
          </div>
          {renderChangePct(kpis?.avg_time_to_hire?.change_pct, true)}
        </div>
      </div>

      {/* ── Row 2: Hiring Funnel + Recruitment Trend ───────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Hiring Funnel (4 cols) */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-5 h-5 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center text-xs font-bold">
              ▼
            </div>
            <h2 className="text-sm font-bold text-slate-900">
              Hiring Funnel <span className="text-xs font-normal text-slate-500">(Last {days} Days)</span>
            </h2>
          </div>

          {!data?.funnel || data.funnel.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No funnel data recorded yet.
            </div>
          ) : (
            <div className="space-y-3 py-2">
              {data.funnel.map((step, idx) => {
                const bgColors = [
                  "bg-blue-600",
                  "bg-teal-500",
                  "bg-emerald-500",
                  "bg-amber-500",
                  "bg-orange-500",
                ];
                const bg = bgColors[idx % bgColors.length];
                return (
                  <div key={step.stage} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>{step.stage}</span>
                      <span className="text-slate-900 font-bold">
                        {step.count.toLocaleString()} ({step.percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${bg} transition-all duration-500`}
                        style={{ width: `${step.percentage > 0 ? Math.max(6, step.percentage) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="text-[11px] text-slate-400 text-center pt-2 border-t border-slate-100">
            Conversion stages for all open job requirements
          </div>
        </div>

        {/* Right: Recruitment Trend (8 cols) */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">Recruitment Trend</h2>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Applications
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                Interviews
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                Hires
              </span>
            </div>
          </div>

          {!data?.recruitment_trend || data.recruitment_trend.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400 text-center">
              No recruitment trend data recorded for this period yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.recruitment_trend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tickLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0", fontSize: "12px" }}
                  />
                  <Line type="monotone" dataKey="applications" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} name="Applications" />
                  <Line type="monotone" dataKey="interviews" stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 3 }} name="Interviews" />
                  <Line type="monotone" dataKey="hires" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 3 }} name="Hires" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* ── Candidate Mix Card (Status, Seniority, Domain) ─────────── */}
      <CandidateMixCard
        statusData={statusMix}
        seniorityDistribution={seniorityMix}
        domainDistribution={domainMix}
        loading={mixLoading}
      />

      {/* ── Row 3: Recent Job Openings + Upcoming Interviews + Recent Candidates ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Col 1: Recent Job Openings */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Briefcase size={16} className="text-teal-600" />
                <h2 className="text-sm font-bold text-slate-900">Recent Job Openings</h2>
              </div>
              <button
                onClick={() => navigate("/job-openings")}
                className="text-xs font-semibold text-teal-600 hover:text-teal-800 cursor-pointer"
              >
                View All Jobs →
              </button>
            </div>

            {!data?.recent_jobs || data.recent_jobs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No active job openings yet.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 font-semibold">
                    <th className="pb-2.5">Job Title</th>
                    <th className="pb-2.5 text-center">Applicants</th>
                    <th className="pb-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {data.recent_jobs.map((j) => (
                    <tr key={j.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-2.5 font-bold text-slate-900 pr-2">{j.title}</td>
                      <td className="py-2.5 text-center font-semibold text-slate-700">{j.applicants}</td>
                      <td className="py-2.5 text-right">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ● {j.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Col 2: Upcoming Interviews */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calendar size={16} className="text-teal-600" />
                <h2 className="text-sm font-bold text-slate-900">Upcoming Interviews</h2>
              </div>
              <button
                onClick={() => navigate("/interviews")}
                className="text-xs font-semibold text-teal-600 hover:text-teal-800 cursor-pointer"
              >
                View Calendar →
              </button>
            </div>

            {!data?.upcoming_interviews || data.upcoming_interviews.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No upcoming interviews scheduled.
              </div>
            ) : (
              <div className="space-y-3">
                {data.upcoming_interviews.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 hover:border-slate-200 transition bg-slate-50/50">
                    <div className="flex items-center gap-3">
                      <div className="bg-blue-50 border border-blue-200 text-blue-700 font-bold text-[11px] rounded-lg px-2 py-1 text-center leading-tight">
                        {inv.date_badge}
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-900">{inv.job_title}</h3>
                        <p className="text-[11px] text-slate-500">{inv.time_window}</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md shadow-2xs">
                      {inv.panel_label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Col 3: Recent Candidates */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-teal-600" />
                <h2 className="text-sm font-bold text-slate-900">Recent Candidates</h2>
              </div>
              <button
                onClick={() => navigate("/database")}
                className="text-xs font-semibold text-teal-600 hover:text-teal-800 cursor-pointer"
              >
                View All Candidates →
              </button>
            </div>

            {(!data?.recent_candidates || data.recent_candidates.length === 0) ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No candidate applications recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {data.recent_candidates.map((c) => {
                  const stageColors: Record<string, string> = {
                    Shortlisted: "bg-emerald-50 text-emerald-700 border-emerald-200",
                    Interview: "bg-blue-50 text-blue-700 border-blue-200",
                    Screening: "bg-purple-50 text-purple-700 border-purple-200",
                    Selected: "bg-teal-50 text-teal-700 border-teal-200",
                    Applied: "bg-slate-50 text-slate-700 border-slate-200",
                  };
                  const pillClass = stageColors[c.stage] || "bg-slate-50 text-slate-700 border-slate-200";

                  return (
                    <div key={c.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 transition">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center">
                          {c.name.charAt(0)}
                        </div>
                        <div>
                          <h3 className="text-xs font-bold text-slate-900">{c.name}</h3>
                          <p className="text-[11px] text-slate-500">{c.role_experience}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="flex items-center gap-1 text-[11px] font-bold text-amber-600">
                          <Star size={12} className="fill-amber-400 text-amber-400" />
                          <span>{c.rating}</span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${pillClass}`}>
                          {c.stage}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
