import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Briefcase,
  Calendar,
  ChevronDown,
  Clock,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Star,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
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
import { fetchCompanies, type Company } from "../utils/jobsApi";
import { allowed, getStoredUser } from "../components/shell/navigation";
import { useTheme } from "../theme/ThemeProvider";
import CandidateMixCard, { type DistributionSlice } from "../components/dashboard/CandidateMixCard";
import {
  Avatar,
  Button,
  Card,
  CardFooter,
  CardHeader,
  KpiCard,
  KpiRow,
  PillTabs,
  StatusPill,
} from "../components/ui";

type RangeMode = "7" | "30" | "90" | "custom";

interface SeriesConfig {
  key: "applications" | "interviews" | "hires";
  label: string;
  color: string;
}

const TREND_SERIES: SeriesConfig[] = [
  { key: "applications", label: "Applications", color: "#507DA5" },
  { key: "interviews", label: "Interviews", color: "#A57D94" },
  { key: "hires", label: "Hires", color: "#638B79" },
];

const FUNNEL_COLORS = ["#507DA5", "#638B79", "#A57D94", "#C18A62", "#343B46"];
const FUNNEL_WIDTHS = [100, 82, 64, 46, 28];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

function formatDelta(pct: number | null | undefined, invertPositive = false) {
  if (pct === null || pct === undefined || Number.isNaN(pct) || pct === 0) return null;
  const good = invertPositive ? pct < 0 : pct > 0;
  return (
    <span
      className={`font-semibold tabular-nums ${
        good ? "text-[#3A6350] dark:text-emerald-400" : "text-[#8A4B5E] dark:text-rose-400"
      }`}
    >
      {pct > 0 ? `+${pct}%` : `${pct}%`}
    </span>
  );
}

function buildDistributionQuery(
  rangeMode: RangeMode,
  customFrom: string,
  customTo: string
): DashboardFilterQuery {
  const tzOffset = new Date().getTimezoneOffset();
  if (rangeMode === "7") return { dateRange: "7d", tzOffset };
  if (rangeMode === "30") return { dateRange: "30d", tzOffset };
  if (rangeMode === "90") return { dateRange: "90d", tzOffset };
  return {
    dateRange: "custom",
    startDate: customFrom,
    endDate: customTo,
    tzOffset,
  };
}

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-[13.5px] leading-snug shadow-[var(--card-shadow)] min-w-[172px]">
      <div className="font-semibold text-[var(--ink)] mb-1.5">{label}</div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-[var(--muted)]">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-[var(--ink)] tabular-nums">
              {Number(entry.value ?? 0).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CompanyDashboard() {
  const navigate = useNavigate();
  const { logo } = useTheme();
  const [rangeMode, setRangeMode] = useState<RangeMode>("30");
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 13);
    return toIsoDate(d);
  });
  const [customTo, setCustomTo] = useState<string>(() => toIsoDate(new Date()));

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(customFrom);
  const [draftTo, setDraftTo] = useState(customTo);
  const [customError, setCustomError] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<CompanyDashboardData | null>(null);
  const [companyInfo, setCompanyInfo] = useState<Company | null>(null);
  const [statusMix, setStatusMix] = useState<DistributionSlice[]>([]);
  const [seniorityMix, setSeniorityMix] = useState<DistributionSlice[]>([]);
  const [domainMix, setDomainMix] = useState<DistributionSlice[]>([]);
  const [mixLoading, setMixLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});

  const currentUser = getStoredUser();
  const userCompany = currentUser?.company_name || "";
  const canCreateJob = allowed(currentUser, "jobs:create");

  useEffect(() => {
    let active = true;
    fetchCompanies()
      .then((list) => {
        if (!active || !Array.isArray(list) || list.length === 0) return;
        const match =
          list.find((c) => c.id === currentUser?.company_id) || list[0];
        if (match) setCompanyInfo(match);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currentUser?.company_id]);

  const effectiveDays = useMemo(() => {
    if (rangeMode !== "custom") return Number(rangeMode);
    const a = new Date(`${customFrom}T00:00:00`);
    const b = new Date(`${customTo}T00:00:00`);
    const diff = Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
    return Number.isFinite(diff) && diff > 0 ? diff : 30;
  }, [rangeMode, customFrom, customTo]);

  const loadData = useCallback(
    async (mode: RangeMode, from: string, to: string) => {
      setLoading(true);
      setMixLoading(true);
      setError(null);

      const daysArg =
        mode === "custom"
          ? Math.max(
              1,
              Math.round(
                (new Date(`${to}T00:00:00`).getTime() -
                  new Date(`${from}T00:00:00`).getTime()) /
                  86_400_000
              ) + 1
            )
          : Number(mode);

      const distQuery = buildDistributionQuery(mode, from, to);

      const [dashRes, distRes, pipeRes] = await Promise.allSettled([
        mode === "custom"
          ? fetchCompanyDashboard(daysArg, from, to)
          : fetchCompanyDashboard(daysArg),
        getDashboardDistributions(distQuery),
        getDashboardPipeline(distQuery),
      ]);

      if (dashRes.status === "fulfilled") {
        setData(dashRes.value);
      } else {
        setError(
          (dashRes.reason as Error)?.message || "Failed to load company dashboard"
        );
      }

      if (distRes.status === "fulfilled") {
        const d = distRes.value || {};
        setSeniorityMix(
          Array.isArray(d.seniorityDistribution) ? d.seniorityDistribution : []
        );
        setDomainMix(
          Array.isArray(d.domainDistribution) ? d.domainDistribution : []
        );
        const inlineStatus = d.statusData || d.statusDistribution;
        if (Array.isArray(inlineStatus)) {
          setStatusMix(inlineStatus);
        } else if (pipeRes.status === "fulfilled") {
          setStatusMix(
            Array.isArray(pipeRes.value?.statusData)
              ? pipeRes.value.statusData
              : []
          );
        } else {
          setStatusMix([]);
        }
      } else {
        setSeniorityMix([]);
        setDomainMix([]);
        if (pipeRes.status === "fulfilled") {
          setStatusMix(
            Array.isArray(pipeRes.value?.statusData)
              ? pipeRes.value.statusData
              : []
          );
        } else {
          setStatusMix([]);
        }
      }

      setLoading(false);
      setMixLoading(false);
    },
    []
  );

  useEffect(() => {
    void loadData(rangeMode, customFrom, customTo);
  }, [loadData, rangeMode, customFrom, customTo]);

  const openCustomRangeModal = () => {
    setDraftFrom(customFrom);
    setDraftTo(customTo);
    setCustomError(null);
    setCustomModalOpen(true);
  };

  const handleRangeChange = (next: RangeMode) => {
    if (next === "custom") {
      openCustomRangeModal();
      return;
    }
    setRangeMode(next);
  };

  const applyCustomRange = () => {
    if (!draftFrom || !draftTo) {
      setCustomError("Select both dates.");
      return;
    }
    const a = new Date(`${draftFrom}T00:00:00`);
    const b = new Date(`${draftTo}T00:00:00`);
    const today = new Date(`${toIsoDate(new Date())}T00:00:00`);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
      setCustomError("Enter valid dates.");
      return;
    }
    if (a > b) {
      setCustomError("“From” must be on or before “To”.");
      return;
    }
    if (b > today) {
      setCustomError("Future dates are not available.");
      return;
    }
    if ((b.getTime() - a.getTime()) / 86_400_000 > 364) {
      setCustomError("Range cannot exceed 365 days.");
      return;
    }
    setCustomFrom(draftFrom);
    setCustomTo(draftTo);
    setRangeMode("custom");
    setCustomModalOpen(false);
  };

  const toggleSeries = (key: string) => {
    const visibleCount = TREND_SERIES.filter((s) => !hiddenSeries[s.key]).length;
    if (!hiddenSeries[key] && visibleCount <= 1) return;
    setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const rangeLabel = useMemo(() => {
    if (rangeMode === "custom") {
      return `${formatShortDate(customFrom)} – ${formatShortDate(customTo)}`;
    }
    return `Last ${effectiveDays} Days`;
  }, [rangeMode, customFrom, customTo, effectiveDays]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[420px] gap-3">
        <Loader2 className="animate-spin text-[var(--bl)]" size={32} />
        <p className="text-sm text-[var(--muted)] font-medium">
          Loading company dashboard...
        </p>
      </div>
    );
  }

  const kpis = data?.kpis;
  const displayCompanyName = companyInfo?.name || userCompany;
  const companySubParts = [
    companyInfo?.industry,
    companyInfo?.plan ? `${companyInfo.plan} plan` : null,
  ].filter(Boolean);

  const funnel = data?.funnel || [];
  const funnelTop = funnel[0]?.count ?? 0;
  const funnelBottom = funnel[funnel.length - 1]?.count ?? 0;
  const overallConversionPct =
    funnelTop > 0 ? ((funnelBottom / funnelTop) * 100).toFixed(1) : "0.0";

  return (
    <div className="space-y-5 pb-6">
      {/* ── Row 0: Company context + header actions ───────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {displayCompanyName ? (
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              name={displayCompanyName}
              src={logo || companyInfo?.logo_url || undefined}
              size="lg"
              shape="rounded"
              variant="pastel"
            />
            <div className="min-w-0">
              <div className="text-[17px] font-semibold leading-tight text-[var(--ink)] truncate">
                {displayCompanyName}
              </div>
              {companySubParts.length > 0 && (
                <div className="text-[14px] text-[var(--muted)] leading-tight mt-0.5 truncate">
                  {companySubParts.join(" · ")}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div />
        )}

        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
          <div className="relative inline-flex items-center">
            <Calendar
              size={16}
              className="pointer-events-none absolute left-4 text-[var(--muted)]"
            />
            <select
              aria-label="Company Date Range"
              value={rangeMode}
              onChange={(e) => handleRangeChange(e.target.value as RangeMode)}
              className="appearance-none h-[44px] pl-10 pr-9 rounded-full bg-[var(--surface)] border border-[var(--line)] shadow-[var(--card-shadow)] text-[14.5px] font-semibold text-[var(--ink)] hover:bg-[var(--hover-bg)] outline-none cursor-pointer transition-colors"
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="custom">
                {rangeMode === "custom" ? rangeLabel : "Custom Date Range"}
              </option>
            </select>
            <ChevronDown
              size={15}
              className="pointer-events-none absolute right-3.5 text-[var(--muted)]"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadData(rangeMode, customFrom, customTo)}
            title="Refresh metrics"
            aria-label="Refresh metrics"
            className="w-[44px] h-[44px] rounded-full bg-[var(--surface)] border border-[var(--line)] shadow-[var(--card-shadow)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>

          {canCreateJob && (
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate("/job-openings/new")}
            >
              <Plus size={17} />
              <span>Create Job Opening</span>
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[16px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      {/* ── Row 1: 6 KPI Cards ────────────────────────────────────── */}
      <KpiRow>
        <KpiCard
          tone="peach"
          icon={<Briefcase size={17} />}
          label="Active Jobs"
          value={
            kpis?.active_jobs?.value != null
              ? kpis.active_jobs.value.toLocaleString()
              : "—"
          }
          caption="Currently published openings"
          delta={formatDelta(kpis?.active_jobs?.change_pct)}
        />
        <KpiCard
          tone="blue"
          icon={<Users size={17} />}
          label="Total Candidates"
          value={
            kpis?.total_candidates?.value != null
              ? kpis.total_candidates.value.toLocaleString()
              : "—"
          }
          caption="Candidates in company database"
          delta={formatDelta(kpis?.total_candidates?.change_pct)}
        />
        <KpiCard
          tone="mint"
          icon={<Mail size={17} />}
          label="New Applications"
          value={
            kpis?.new_applications?.value != null
              ? kpis.new_applications.value.toLocaleString()
              : "—"
          }
          caption="Recent applications"
          delta={formatDelta(kpis?.new_applications?.change_pct)}
        />
        <KpiCard
          tone="teal"
          icon={<Video size={17} />}
          label="Interviews"
          value={
            kpis?.interviews?.value != null
              ? kpis.interviews.value.toLocaleString()
              : "—"
          }
          caption="Scheduled interviews"
          delta={formatDelta(kpis?.interviews?.change_pct)}
        />
        <KpiCard
          tone="coral"
          icon={<Award size={17} />}
          label="Hires"
          value={
            kpis?.hires?.value != null
              ? kpis.hires.value.toLocaleString()
              : "—"
          }
          caption="Selected candidates"
          delta={formatDelta(kpis?.hires?.change_pct)}
        />
        <KpiCard
          tone="mauve"
          icon={<Clock size={17} />}
          label="Average Time to Hire"
          value={
            kpis?.avg_time_to_hire?.value_days != null
              ? kpis.avg_time_to_hire.value_days
              : "—"
          }
          unit={kpis?.avg_time_to_hire?.value_days != null ? "Days" : undefined}
          caption="Recruitment efficiency"
          delta={formatDelta(kpis?.avg_time_to_hire?.change_pct, true)}
        />
      </KpiRow>

      {/* ── Row 2: Recruitment Trend + Hiring Funnel ──────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] gap-5 items-stretch">
        <Card>
          <CardHeader
            title="Recruitment Trend"
            subtitle={`${rangeLabel} · Applications, interviews and hires`}
          />

          <div className="mb-4">
            <PillTabs<RangeMode>
              ariaLabel="Recruitment trend date range"
              value={rangeMode}
              onChange={handleRangeChange}
              options={[
                { value: "7", label: "Last 7 Days" },
                { value: "30", label: "Last 30 Days" },
                { value: "90", label: "Last 90 Days" },
                {
                  value: "custom",
                  label: "Custom Date Range",
                  icon: <Calendar size={15} />,
                },
              ]}
            />
          </div>

          <div className="flex-1 min-h-[250px]">
            {!data?.recruitment_trend || data.recruitment_trend.length === 0 ? (
              <div className="h-[250px] flex items-center justify-center text-sm text-[var(--muted)] text-center">
                No recruitment trend data recorded for this period yet.
              </div>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.recruitment_trend}
                    margin={{ top: 10, right: 14, left: -14, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="0"
                      vertical={false}
                      stroke="var(--line)"
                    />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "var(--muted)" }}
                      dy={6}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "var(--muted)" }}
                      allowDecimals={false}
                    />
                    <Tooltip
                      content={<TrendTooltip />}
                      cursor={{ stroke: "#68717D", strokeDasharray: "3 4" }}
                    />
                    {TREND_SERIES.map((s) =>
                      hiddenSeries[s.key] ? null : (
                        <Line
                          key={s.key}
                          type="monotone"
                          dataKey={s.key}
                          name={s.label}
                          stroke={s.color}
                          strokeWidth={2.4}
                          dot={{
                            r: 4,
                            fill: s.color,
                            stroke: "#ffffff",
                            strokeWidth: 2,
                          }}
                          activeDot={{
                            r: 6.5,
                            fill: s.color,
                            stroke: "#ffffff",
                            strokeWidth: 2.5,
                          }}
                        />
                      )
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <CardFooter>
            <div className="flex flex-wrap items-center gap-3">
              {TREND_SERIES.map((s) => {
                const isOff = !!hiddenSeries[s.key];
                return (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={!isOff}
                    onClick={() => toggleSeries(s.key)}
                    className={`inline-flex items-center gap-2 rounded-[8px] px-1.5 py-0.5 text-[14.5px] transition-opacity cursor-pointer ${
                      isOff ? "opacity-40 line-through" : "text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="text-[13.5px] text-[var(--muted)]">
              Hover the chart for daily details
            </span>
          </CardFooter>
        </Card>

        {/* Hiring Funnel */}
        <Card>
          <CardHeader
            title="Hiring Funnel"
            subtitle="Candidate progression across all open pipelines"
          />

          {funnel.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-[var(--muted)]">
              No funnel data recorded yet.
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center gap-3">
              <div className="grid grid-cols-[minmax(68px,96px)_minmax(0,1fr)_84px] gap-x-3.5 items-center text-[13.5px] font-semibold text-[var(--muted)]">
                <span className="col-span-2">Stage</span>
                <span className="text-right">Conversion</span>
              </div>

              {funnel.map((step, idx) => {
                const color = FUNNEL_COLORS[idx % FUNNEL_COLORS.length];
                const barWidth =
                  FUNNEL_WIDTHS[idx] ?? Math.max(20, 100 - idx * 16);
                const prevCount = idx > 0 ? funnel[idx - 1].count : 0;
                const convPct =
                  idx === 0
                    ? step.count > 0
                      ? 100
                      : 0
                    : step.conversion_rate != null
                      ? step.conversion_rate
                      : prevCount > 0
                        ? (step.count / prevCount) * 100
                        : 0;

                return (
                  <div
                    key={step.stage}
                    className="group grid grid-cols-[minmax(68px,96px)_minmax(0,1fr)_84px] gap-x-3.5 items-center"
                  >
                    <div className="h-[48px] flex items-center justify-center">
                      <div
                        className="h-[48px] rounded-[7px] transition-all duration-200 group-hover:brightness-110 group-hover:translate-x-0.5"
                        style={{ width: `${barWidth}%`, backgroundColor: color }}
                      />
                    </div>
                    <div className="min-w-0 flex flex-col justify-center leading-tight">
                      <span className="text-[14.5px] font-medium text-[var(--ink)] truncate">
                        {step.stage}
                      </span>
                      <span className="text-[18px] font-medium text-[var(--ink)] tabular-nums mt-0.5">
                        {step.count.toLocaleString()}
                      </span>
                    </div>
                    <div className="text-right leading-tight tabular-nums">
                      <span className="block text-[15.5px] font-medium text-[var(--ink)]">
                        {idx === 0 ? `${Math.round(convPct)}%` : `${convPct.toFixed(1)}%`}
                      </span>
                      <span className="block text-[12.5px] text-[var(--muted)] mt-0.5">
                        {idx === 0 ? "of total" : "of previous"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {funnel.length > 0 && (
            <CardFooter>
              <span>Overall conversion</span>
              <span className="font-semibold text-[var(--ink)]">
                {overallConversionPct}% applied → selected
              </span>
            </CardFooter>
          )}
        </Card>
      </div>

      {/* ── Row 3: Recent Job Openings + Upcoming Interviews + Recent Candidates ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Recent Job Openings */}
        <Card>
          <CardHeader
            title="Recent Job Openings"
            subtitle="Latest published positions"
          />
          <div className="flex-1 flex flex-col">
            {!data?.recent_jobs || data.recent_jobs.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-10 text-sm text-[var(--muted)]">
                No active job openings yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {data.recent_jobs.slice(0, 5).map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => navigate(`/job-openings?jobId=${encodeURIComponent(j.id)}`)}
                    className="w-full grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-3 px-2 -mx-2 rounded-[12px] text-left hover:bg-[var(--hover-bg)]/70 transition-colors cursor-pointer"
                  >
                    <span className="font-semibold text-[15px] leading-snug text-[var(--ink)] truncate">
                      {j.title}
                    </span>
                    <span className="text-right font-semibold text-[14.5px] text-[var(--ink)] tabular-nums">
                      {j.applicants.toLocaleString()}
                      <span className="block text-[12.5px] font-normal text-[var(--muted)]">
                        applicants
                      </span>
                    </span>
                    <StatusPill label={j.status} />
                  </button>
                ))}
              </div>
            )}
          </div>
          <CardFooter>
            <span />
            <Button variant="link" onClick={() => navigate("/job-openings")}>
              <span>View All Jobs</span>
              <ArrowRight size={15} />
            </Button>
          </CardFooter>
        </Card>

        {/* Upcoming Interviews */}
        <Card>
          <CardHeader
            title="Upcoming Interviews"
            subtitle="Next scheduled interviews"
          />
          <div className="flex-1 flex flex-col">
            {!data?.upcoming_interviews || data.upcoming_interviews.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-10 text-sm text-[var(--muted)]">
                No upcoming interviews scheduled.
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {data.upcoming_interviews.slice(0, 4).map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => navigate("/interviews")}
                    className="w-full text-left py-3 px-2 -mx-2 rounded-[12px] hover:bg-[var(--hover-bg)]/70 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-[15px] text-[var(--ink)] leading-snug truncate">
                          {inv.candidate_name || inv.job_title}
                        </div>
                        {inv.candidate_name && (
                          <div className="text-[13.5px] text-[var(--muted)] truncate">
                            {inv.job_title}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0 leading-snug">
                        <div className="font-semibold text-[14.5px] text-[var(--ink)]">
                          {inv.date_badge}
                        </div>
                        <div className="text-[13px] text-[var(--muted)]">
                          {inv.time_window}
                        </div>
                      </div>
                    </div>
                    {inv.panel_label && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusPill label={inv.panel_label} tone="info" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          <CardFooter>
            <span />
            <Button variant="link" onClick={() => navigate("/interviews")}>
              <span>View Calendar</span>
              <ArrowRight size={15} />
            </Button>
          </CardFooter>
        </Card>

        {/* Recent Candidates */}
        <Card>
          <CardHeader
            title="Recent Candidates"
            subtitle="Latest candidate activity"
          />
          <div className="flex-1 flex flex-col">
            {!data?.recent_candidates || data.recent_candidates.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-10 text-sm text-[var(--muted)]">
                No candidate applications recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {data.recent_candidates.slice(0, 5).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => navigate(`/candidates/${encodeURIComponent(c.id)}`)}
                    className="w-full grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 py-3 px-2 -mx-2 rounded-[12px] text-left hover:bg-[var(--hover-bg)]/70 transition-colors cursor-pointer"
                  >
                    <Avatar name={c.name} src={c.photo_url} size="md" shape="circle" />
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-[var(--ink)] leading-snug truncate">
                        {c.name}
                      </div>
                      <div className="text-[13.5px] text-[var(--muted)] truncate">
                        {c.role_experience}
                      </div>
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      {c.rating != null && c.rating > 0 && (
                        <span className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#94642A] tabular-nums">
                          <Star size={12} className="fill-[#B9803F] text-[#B9803F]" />
                          {Number(c.rating).toFixed(1)}
                        </span>
                      )}
                      <StatusPill label={c.stage} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <CardFooter>
            <span />
            <Button variant="link" onClick={() => navigate("/database")}>
              <span>View All Candidates</span>
              <ArrowRight size={15} />
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* ── Row 4: More insights (preserved existing distribution widgets) ── */}
      <div className="pt-2 space-y-3">
        <h2 className="text-[16px] font-semibold text-[var(--muted)]">More insights</h2>
        <CandidateMixCard
          statusData={statusMix}
          seniorityDistribution={seniorityMix}
          domainDistribution={domainMix}
          loading={mixLoading}
        />
      </div>

      {/* ── Custom Date Range Modal ───────────────────────────────── */}
      {customModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          onClick={() => setCustomModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="custom-range-title"
            className="w-full max-w-[520px] rounded-[22px] border border-[var(--line)] bg-[var(--surface)] shadow-[0_30px_70px_-20px_rgba(0,0,0,0.4)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4">
              <h3
                id="custom-range-title"
                className="text-[20px] font-semibold text-[var(--ink)]"
              >
                Custom Date Range
              </h3>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                aria-label="Close dialog"
                className="w-9 h-9 rounded-[10px] grid place-items-center text-[var(--muted)] hover:bg-[var(--hover-bg)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-[14.5px] font-semibold text-[var(--ink)]">
                  <span>From</span>
                  <input
                    type="date"
                    value={draftFrom}
                    max={toIsoDate(new Date())}
                    onChange={(e) => {
                      setDraftFrom(e.target.value);
                      setCustomError(null);
                    }}
                    className="h-[46px] rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 text-[15px] font-normal text-[var(--ink)] outline-none focus:border-[var(--bl)]"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[14.5px] font-semibold text-[var(--ink)]">
                  <span>To</span>
                  <input
                    type="date"
                    value={draftTo}
                    max={toIsoDate(new Date())}
                    onChange={(e) => {
                      setDraftTo(e.target.value);
                      setCustomError(null);
                    }}
                    className="h-[46px] rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 text-[15px] font-normal text-[var(--ink)] outline-none focus:border-[var(--bl)]"
                  />
                </label>
              </div>
              {customError && (
                <p className="text-[13.5px] font-medium text-[#8A4B5E] dark:text-rose-400">
                  {customError}
                </p>
              )}
              <p className="text-[13.5px] text-[var(--muted)]">
                Choose a range of up to 365 days. Updates KPIs and the Recruitment Trend.
              </p>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-[var(--line)] px-6 py-4">
              <Button variant="secondary" onClick={() => setCustomModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={applyCustomRange}>
                Apply Range
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
