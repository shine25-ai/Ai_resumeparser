import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Award,
  BarChart3,
  Briefcase,
  Building,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Settings,
  UserPlus,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  downloadRecruitmentReportsCsv,
  fetchPlatformDashboard,
  type FunnelStageItem,
  type PlatformDashboardData,
} from "../utils/analyticsApi";
import { fetchAllCompanies, type Company } from "../utils/jobsApi";
import { useFeedback } from "../components/ui/Feedback";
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

type RangeValue = "7" | "30" | "90" | "365";
type CompanyMetric = "candidates" | "interviews";

interface SeriesConfig {
  key: "applications" | "interviews" | "hires";
  label: string;
  color: string;
}

const ACTIVITY_SERIES: SeriesConfig[] = [
  { key: "applications", label: "Applications", color: "#507DA5" },
  { key: "interviews", label: "Interviews", color: "#638B79" },
  { key: "hires", label: "Hires", color: "#C18A62" },
];

const PIPELINE_COLORS = ["#91ADC8", "#91B4A3", "#B8A0B9", "#CFA98B", "#8795A8"];
const ACTIVITY_DOT_COLORS = ["#507DA5", "#A57D94", "#638B79", "#C18A62", "#3F4A5C"];

function formatDeltaLabel(pct: number | null | undefined) {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return null;
  const sign = pct > 0 ? "+" : "";
  const color =
    pct === 0
      ? "text-[var(--muted)]"
      : pct > 0
        ? "text-[#2F5A47] dark:text-emerald-400"
        : "text-[#8A4B5E] dark:text-rose-400";
  return (
    <span>
      <strong className={`font-semibold tabular-nums ${color}`}>
        {sign}
        {pct}%
      </strong>{" "}
      vs prior
    </span>
  );
}

function ActivityTooltip({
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
    <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-[13.5px] leading-snug shadow-[var(--card-shadow)] min-w-[176px]">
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

function ConcentricPipeline({
  stages,
  rangeLabel,
}: {
  stages: FunnelStageItem[];
  rangeLabel: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const size = 176;
  const strokeWidth = 9;
  const gap = 6;
  const step = strokeWidth + gap;
  const center = size / 2;

  const topCount = stages[0]?.count ?? 0;
  const bottomCount = stages[stages.length - 1]?.count ?? 0;
  const overallPct = topCount > 0 ? ((bottomCount / topCount) * 100).toFixed(1) : "0.0";

  const items = useMemo(
    () =>
      stages.map((s, idx) => {
        const shareOfTotal =
          idx === 0
            ? topCount > 0
              ? 100
              : 0
            : topCount > 0
              ? Math.max(0, (s.count / topCount) * 100)
              : 0;
        const prevCount = idx > 0 ? stages[idx - 1].count : 0;
        const fromPrev =
          idx === 0
            ? null
            : s.conversion_rate != null
              ? s.conversion_rate
              : prevCount > 0
                ? Math.max(0, (s.count / prevCount) * 100)
                : null;
        return {
          stage: s.stage,
          count: s.count,
          shareOfTotal,
          fromPrev,
          color: PIPELINE_COLORS[idx % PIPELINE_COLORS.length],
        };
      }),
    [stages, topCount]
  );

  const hoveredItem = hoveredIdx !== null ? items[hoveredIdx] : null;

  return (
    <Card>
      <CardHeader
        title="Recruitment Pipeline"
        subtitle={`${rangeLabel} · Candidate progression`}
      />

      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-12 text-sm text-[var(--muted)]">
          No funnel data recorded yet.
        </div>
      ) : (
        <div className="flex-1 relative grid grid-cols-1 sm:grid-cols-[44fr_56fr] items-center gap-4 py-1">
          <div className="relative flex justify-center">
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="w-full max-w-[176px] h-auto overflow-visible"
              role="img"
              aria-label={`Recruitment pipeline concentric rings: ${items
                .map((i) => `${i.stage} ${i.count}`)
                .join(", ")}`}
            >
              {items.map((item, idx) => {
                const r = size / 2 - strokeWidth / 2 - idx * step;
                if (r <= 4) return null;
                const circumference = 2 * Math.PI * r;
                const progress = Math.min(1, item.shareOfTotal / 100);
                const dimmed = hoveredIdx !== null && hoveredIdx !== idx;
                return (
                  <g
                    key={item.stage}
                    className="transition-opacity duration-150 cursor-pointer"
                    style={{ opacity: dimmed ? 0.35 : 1 }}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <circle
                      cx={center}
                      cy={center}
                      r={r}
                      fill="none"
                      stroke="var(--hover-bg)"
                      strokeWidth={strokeWidth}
                    />
                    {progress > 0 && (
                      <circle
                        cx={center}
                        cy={center}
                        r={r}
                        fill="none"
                        stroke={item.color}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={circumference.toFixed(2)}
                        strokeDashoffset={(circumference * (1 - progress)).toFixed(2)}
                        transform={`rotate(-90 ${center} ${center})`}
                      />
                    )}
                    <circle
                      cx={center}
                      cy={center}
                      r={r}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={step}
                    />
                  </g>
                );
              })}
            </svg>

            {hoveredItem && (
              <div className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-10 rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] shadow-[var(--card-shadow)] whitespace-nowrap min-w-[176px]">
                <div className="font-semibold text-[var(--ink)] mb-1">
                  {hoveredItem.stage}
                </div>
                <div className="flex justify-between gap-4 text-[var(--muted)]">
                  <span>Candidates</span>
                  <strong className="text-[var(--ink)] tabular-nums">
                    {hoveredItem.count.toLocaleString()}
                  </strong>
                </div>
                <div className="flex justify-between gap-4 text-[var(--muted)]">
                  <span>Of all applicants</span>
                  <strong className="text-[var(--ink)] tabular-nums">
                    {hoveredItem.shareOfTotal.toFixed(1)}%
                  </strong>
                </div>
                <div className="flex justify-between gap-4 text-[var(--muted)]">
                  <span>From previous stage</span>
                  <strong className="text-[var(--ink)] tabular-nums">
                    {hoveredItem.fromPrev === null
                      ? "—"
                      : `${hoveredItem.fromPrev.toFixed(1)}%`}
                  </strong>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-0.5 min-w-0">
            {items.map((item, idx) => {
              const isActive = hoveredIdx === idx;
              const dimmed = hoveredIdx !== null && !isActive;
              return (
                <div
                  key={item.stage}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`grid grid-cols-[8px_minmax(0,1fr)_auto_54px] items-center gap-x-2 px-2 py-2 rounded-[10px] transition-all cursor-default ${
                    isActive ? "bg-[var(--hover-bg)]" : ""
                  }`}
                  style={{ opacity: dimmed ? 0.55 : 1 }}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-[14px] font-medium text-[var(--ink-2)] truncate">
                    {item.stage}
                  </span>
                  <span className="text-[15.5px] font-semibold text-[var(--ink)] tabular-nums text-right">
                    {item.count.toLocaleString()}
                  </span>
                  {item.fromPrev === null ? (
                    <span className="text-[12.5px] text-[var(--muted)] text-right pr-2">
                      —
                    </span>
                  ) : (
                    <span className="justify-self-end text-[12px] font-medium px-2 py-0.5 rounded-full bg-[var(--hover-bg)] text-[var(--muted)] tabular-nums">
                      {item.fromPrev.toFixed(1)}%
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <CardFooter>
          <span>Overall conversion</span>
          <span className="font-semibold text-[var(--ink)]">
            {overallPct}% applied → selected
          </span>
        </CardFooter>
      )}
    </Card>
  );
}

interface QuickActionRow {
  label: string;
  to: string;
  bg: string;
  fg: string;
  icon: ReactNode;
}

const QUICK_ACTIONS: QuickActionRow[] = [
  {
    label: "Create Company",
    to: "/companies/new",
    bg: "var(--kpi-blue-bg)",
    fg: "var(--kpi-blue-fg)",
    icon: <Building2 size={20} />,
  },
  {
    label: "Create Admin",
    to: "/settings?tab=roles",
    bg: "var(--kpi-green-bg)",
    fg: "var(--kpi-green-fg)",
    icon: <UserPlus size={20} />,
  },
  {
    label: "Platform Settings",
    to: "/settings?tab=branding",
    bg: "var(--kpi-mauve-bg)",
    fg: "var(--kpi-mauve-fg)",
    icon: <Settings size={20} />,
  },
  {
    label: "View Reports",
    to: "/analytics",
    bg: "var(--kpi-peach-bg)",
    fg: "var(--kpi-peach-fg)",
    icon: <BarChart3 size={20} />,
  },
  {
    label: "Manage Plans & Billing",
    to: "/platform/plans",
    bg: "var(--kpi-teal-bg)",
    fg: "var(--kpi-teal-fg)",
    icon: <CreditCard size={20} />,
  },
];

// "CANDIDATE_UPDATED" -> "Candidate updated", also inside sentences like "Rahul performed CANDIDATE_UPDATED".
function humanizeAction(text: string): string {
  return text.replace(/\b[A-Z]+(?:_[A-Z]+)+\b/g, (code, offset: number) => {
    const words = code.toLowerCase().replace(/_/g, " ");
    return offset === 0 ? words.charAt(0).toUpperCase() + words.slice(1) : words;
  });
}

// "2026-08-02" -> "02 Aug 2026"
function formatDay(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const [days, setDays] = useState<RangeValue>("30");
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [data, setData] = useState<PlatformDashboardData | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});
  const [companyMetric, setCompanyMetric] = useState<CompanyMetric>("candidates");

  const loadData = useCallback(async (rangeVal: RangeValue) => {
    setLoading(true);
    setError(null);
    const numDays = Number(rangeVal);

    const [dashRes, companiesRes] = await Promise.allSettled([
      fetchPlatformDashboard(numDays),
      fetchAllCompanies(),
    ]);

    if (dashRes.status === "fulfilled") {
      setData(dashRes.value);
    } else {
      setError(
        (dashRes.reason as Error)?.message || "Failed to load platform dashboard"
      );
    }

    if (companiesRes.status === "fulfilled" && Array.isArray(companiesRes.value)) {
      setCompanies(companiesRes.value);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData(days);
  }, [loadData, days]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadRecruitmentReportsCsv({ days: Number(days) });
      toast("Platform recruitment report downloaded.", "success");
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Could not export report.",
        "error"
      );
    } finally {
      setExporting(false);
    }
  };

  const toggleSeries = (key: string) => {
    const visibleCount = ACTIVITY_SERIES.filter((s) => !hiddenSeries[s.key]).length;
    if (!hiddenSeries[key] && visibleCount <= 1) return;
    setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const rangeLabel = useMemo(() => {
    if (days === "7") return "Last 7 days";
    if (days === "90") return "Last 90 days";
    if (days === "365") return "Last 12 months";
    return "Last 30 days";
  }, [days]);

  const companyById = useMemo(() => {
    const map = new Map<string, Company>();
    companies.forEach((c) => map.set(c.id, c));
    return map;
  }, [companies]);

  const topTenants = useMemo(() => {
    const activeTenants = companies.filter((c) => c.is_active && !c.is_archived);
    const getVal = (c: Company) =>
      companyMetric === "candidates" ? c.resumes_count ?? 0 : c.interviews_count ?? 0;

    return [...activeTenants]
      .sort((a, b) => getVal(b) - getVal(a))
      .slice(0, 7)
      .map((c) => ({ id: c.id, name: c.name, value: getVal(c) }));
  }, [companies, companyMetric]);

  const hasTenantVolume = topTenants.some((t) => t.value > 0);
  const maxTenantVal = topTenants[0]?.value || 1;

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[420px] gap-3">
        <Loader2 className="animate-spin text-[var(--bl)]" size={32} />
        <p className="text-sm text-[var(--muted)] font-medium">
          Loading platform dashboard...
        </p>
      </div>
    );
  }

  const kpis = data?.kpis;
  const totalCompaniesVal = kpis?.total_companies?.value ?? 0;
  const activeCompaniesVal = kpis?.active_companies?.value ?? 0;
  const activePct =
    totalCompaniesVal > 0
      ? `${((activeCompaniesVal / totalCompaniesVal) * 100).toFixed(1)}% of tenants`
      : undefined;

  return (
    <div className="space-y-5 pb-6">
      {/* ── Header Action Row ─────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <div className="relative inline-flex items-center">
          <Calendar
            size={16}
            className="pointer-events-none absolute left-4 text-[var(--muted)]"
          />
          <select
            aria-label="Platform Date Range"
            value={days}
            onChange={(e) => setDays(e.target.value as RangeValue)}
            className="appearance-none h-[44px] pl-10 pr-9 rounded-full bg-[var(--surface)] border border-[var(--line)] shadow-[var(--card-shadow)] text-[14.5px] font-semibold text-[var(--ink)] hover:bg-[var(--hover-bg)] outline-none cursor-pointer transition-colors"
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 12 months</option>
          </select>
          <ChevronDown
            size={15}
            className="pointer-events-none absolute right-3.5 text-[var(--muted)]"
          />
        </div>

        <button
          type="button"
          onClick={() => void loadData(days)}
          title="Refresh metrics"
          aria-label="Refresh metrics"
          className="w-[44px] h-[44px] rounded-full bg-[var(--surface)] border border-[var(--line)] shadow-[var(--card-shadow)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>

        <Button
          variant="secondary"
          size="md"
          disabled={exporting}
          onClick={() => void handleExport()}
        >
          {exporting ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          <span>Export Report</span>
        </Button>

        <Button
          variant="primary"
          size="md"
          onClick={() => navigate("/companies/new")}
        >
          <Plus size={17} />
          <span>Create Company</span>
        </Button>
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
          tone="blue"
          icon={<Building2 size={17} />}
          label="Total Companies"
          value={
            kpis?.total_companies?.value != null
              ? kpis.total_companies.value.toLocaleString()
              : "—"
          }
          caption={formatDeltaLabel(kpis?.total_companies?.change_pct) ? undefined : "All registered tenants"}
          delta={formatDeltaLabel(kpis?.total_companies?.change_pct)}
        />
        <KpiCard
          tone="mint"
          icon={<Building size={17} />}
          label="Active Companies"
          value={
            kpis?.active_companies?.value != null
              ? kpis.active_companies.value.toLocaleString()
              : "—"
          }
          caption={activePct}
          delta={!activePct ? formatDeltaLabel(kpis?.active_companies?.change_pct) : undefined}
        />
        <KpiCard
          tone="peach"
          icon={<Briefcase size={17} />}
          label="Total Jobs"
          value={
            kpis?.active_jobs?.value != null
              ? kpis.active_jobs.value.toLocaleString()
              : "—"
          }
          caption={formatDeltaLabel(kpis?.active_jobs?.change_pct) ? undefined : "Open for applications"}
          delta={formatDeltaLabel(kpis?.active_jobs?.change_pct)}
        />
        <KpiCard
          tone="mauve"
          icon={<Users size={17} />}
          label="Total Candidates"
          value={
            kpis?.total_candidates?.value != null
              ? kpis.total_candidates.value.toLocaleString()
              : "—"
          }
          caption={formatDeltaLabel(kpis?.total_candidates?.change_pct) ? undefined : "Across all tenants"}
          delta={formatDeltaLabel(kpis?.total_candidates?.change_pct)}
        />
        <KpiCard
          tone="teal"
          icon={<Calendar size={17} />}
          label="Total Interviews"
          value={
            kpis?.interviews?.value != null
              ? kpis.interviews.value.toLocaleString()
              : "—"
          }
          caption={formatDeltaLabel(kpis?.interviews?.change_pct) ? undefined : `Last ${days} days`}
          delta={formatDeltaLabel(kpis?.interviews?.change_pct)}
        />
        <KpiCard
          tone="coral"
          icon={<Award size={17} />}
          label="Total Hires"
          value={
            kpis?.hires?.value != null ? kpis.hires.value.toLocaleString() : "—"
          }
          caption={formatDeltaLabel(kpis?.hires?.change_pct) ? undefined : `Last ${days} days`}
          delta={formatDeltaLabel(kpis?.hires?.change_pct)}
        />
      </KpiRow>

      {/* ── Row 2: Recruitment Activity + Recruitment Pipeline ────── */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,60fr)_minmax(0,40fr)] gap-5 items-stretch">
        <Card>
          <CardHeader
            title="Recruitment Activity"
            subtitle="Applications, interviews and hires over time"
            actions={
              <PillTabs<RangeValue>
                ariaLabel="Recruitment activity time range"
                value={days}
                onChange={setDays}
                options={[
                  { value: "7", label: "7D" },
                  { value: "30", label: "30D" },
                  { value: "90", label: "90D" },
                  { value: "365", label: "12M" },
                ]}
              />
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-2 py-3 mb-3 border-y border-[var(--line)]">
            <div className="flex flex-wrap items-center gap-3">
              {ACTIVITY_SERIES.map((s) => {
                const isOff = !!hiddenSeries[s.key];
                return (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={!isOff}
                    onClick={() => toggleSeries(s.key)}
                    className={`inline-flex items-center gap-2 rounded-[8px] px-1.5 py-0.5 text-[14.5px] transition-opacity cursor-pointer ${
                      isOff
                        ? "opacity-40 line-through"
                        : "text-[var(--muted)] hover:text-[var(--ink)]"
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
              All series share one count scale
            </span>
          </div>

          <div className="flex-1 min-h-[260px]">
            {!data?.activity_trend || data.activity_trend.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-[var(--muted)]">
                No recruitment activity recorded for this period yet.
              </div>
            ) : (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.activity_trend}
                    margin={{ top: 10, right: 14, left: -12, bottom: 4 }}
                  >
                    <defs>
                      {ACTIVITY_SERIES.map((s) => (
                        <linearGradient
                          key={s.key}
                          id={`sa-grad-${s.key}`}
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="5%" stopColor={s.color} stopOpacity={0.14} />
                          <stop offset="95%" stopColor={s.color} stopOpacity={0.01} />
                        </linearGradient>
                      ))}
                    </defs>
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
                      content={<ActivityTooltip />}
                      cursor={{ stroke: "#68717D", strokeDasharray: "3 3" }}
                    />
                    {ACTIVITY_SERIES.map((s) =>
                      hiddenSeries[s.key] ? null : (
                        <Area
                          key={s.key}
                          type="monotone"
                          dataKey={s.key}
                          name={s.label}
                          stroke={s.color}
                          strokeWidth={2.2}
                          fill={`url(#sa-grad-${s.key})`}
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
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </Card>

        <ConcentricPipeline
          stages={data?.funnel || []}
          rangeLabel={rangeLabel}
        />
      </div>

      {/* ── Row 3: Company Activity (Top tenants horizontal bars) ─── */}
      {hasTenantVolume && (
        <Card>
          <CardHeader
            title="Company Activity"
            subtitle="Top 7 tenants by volume"
            actions={
              <PillTabs<CompanyMetric>
                ariaLabel="Company activity metric"
                value={companyMetric}
                onChange={setCompanyMetric}
                options={[
                  { value: "candidates", label: "Candidates" },
                  { value: "interviews", label: "Interviews" },
                ]}
              />
            }
          />
          <div className="divide-y divide-[var(--line)]">
            {topTenants.map((tenant) => {
              const pct = Math.max(
                tenant.value > 0 ? 3 : 0,
                (tenant.value / maxTenantVal) * 100
              );
              return (
                <div
                  key={tenant.id}
                  title={`${tenant.name}: ${tenant.value.toLocaleString()}`}
                  className="grid grid-cols-[140px_minmax(0,1fr)_64px] sm:grid-cols-[240px_minmax(0,1fr)_72px] items-center gap-4 py-3 text-[15px]"
                >
                  <span className="truncate font-medium text-[var(--ink)]">
                    {tenant.name}
                  </span>
                  <div className="h-[10px] rounded-full bg-[var(--hover-bg)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--bl)] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-right font-semibold text-[var(--ink)] tabular-nums">
                    {tenant.value.toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* ── Row 4: Recent Companies Table ─────────────────────────── */}
      <Card>
        <CardHeader
          title="Recent Companies"
          subtitle="Most recently registered tenants"
          actions={
            <Button variant="link" onClick={() => navigate("/companies")}>
              <span>View All Companies</span>
              <ExternalLink size={14} />
            </Button>
          }
        />

        {!data?.recent_companies || data.recent_companies.length === 0 ? (
          <div className="py-10 text-center text-sm text-[var(--muted)]">
            No companies registered yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[14.5px] font-semibold text-[var(--ink-2)]">
                  <th className="py-3 px-3 whitespace-nowrap">Company</th>
                  <th className="py-3 px-3 whitespace-nowrap">Industry</th>
                  <th className="py-3 px-3 whitespace-nowrap">Plan</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Jobs</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    Candidates
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Created</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.recent_companies.slice(0, 5).map((c) => {
                  const full = companyById.get(c.id);
                  const slug = full?.slug;
                  const plan = full?.plan;
                  return (
                    <tr
                      key={c.id}
                      onClick={() =>
                        navigate(`/companies?company=${encodeURIComponent(c.id)}`)
                      }
                      className="cursor-pointer hover:bg-[var(--hover-bg)]/60 transition-colors"
                    >
                      <td className="py-3 px-3 border-t border-[var(--line)] whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={c.name}
                            src={c.logo_url || full?.logo_url}
                            size="md"
                            shape="rounded"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[15px] text-[var(--ink)] leading-tight">
                              {c.name}
                            </div>
                            {slug && (
                              <div className="text-[13px] text-[var(--muted)] leading-tight mt-0.5">
                                {slug}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 border-t border-[var(--line)] text-[14.5px] text-[var(--ink)] whitespace-nowrap">
                        {c.industry || "—"}
                      </td>
                      <td className="py-3 px-3 border-t border-[var(--line)] whitespace-nowrap">
                        {plan ? (
                          <StatusPill label={plan} dot={false} />
                        ) : (
                          <span className="text-[14px] text-[var(--muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 border-t border-[var(--line)] text-right font-medium text-[15px] text-[var(--ink)] tabular-nums whitespace-nowrap">
                        {c.jobs.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 border-t border-[var(--line)] text-right font-medium text-[15px] text-[var(--ink)] tabular-nums whitespace-nowrap">
                        {c.candidates.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 border-t border-[var(--line)] whitespace-nowrap">
                        <StatusPill label={c.status} />
                      </td>
                      <td className="py-3 px-3 border-t border-[var(--line)] text-[14.5px] text-[var(--ink)] whitespace-nowrap">
                        {formatDay(c.created_on)}
                      </td>
                      <td
                        className="py-3 px-3 border-t border-[var(--line)] text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="link"
                          onClick={() =>
                            navigate(
                              `/companies?company=${encodeURIComponent(c.id)}`
                            )
                          }
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ── Row 5: Quick Actions + Recent Activity ────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,35fr)_minmax(0,65fr)] gap-5 items-stretch">
        <Card>
          <CardHeader title="Quick Actions" />
          <div className="flex flex-col gap-2.5">
            {QUICK_ACTIONS.map((qa) => (
              <button
                key={qa.label}
                type="button"
                onClick={() => navigate(qa.to)}
                className="group flex items-center gap-3.5 w-full min-h-[64px] p-2.5 pr-3.5 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] text-left hover:bg-[var(--hover-bg)] hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <span
                  className="w-11 h-11 rounded-[12px] grid place-items-center shrink-0"
                  style={{ backgroundColor: qa.bg, color: qa.fg }}
                >
                  {qa.icon}
                </span>
                <span className="flex-1 text-[15px] font-semibold text-[var(--ink)] truncate">
                  {qa.label}
                </span>
                <ChevronRight
                  size={17}
                  className="text-[var(--muted)] group-hover:translate-x-0.5 transition-transform shrink-0"
                />
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent Activity"
            subtitle="Recent administrative and platform events"
            actions={
              <Button variant="link" onClick={() => navigate("/audit-log")}>
                <span>Open audit logs</span>
                <ExternalLink size={14} />
              </Button>
            }
          />

          {!data?.recent_activity || data.recent_activity.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 text-sm text-[var(--muted)]">
              No recent platform activity yet.
            </div>
          ) : (
            <div className="flex flex-col">
              {data.recent_activity.map((act, idx) => {
                const dotColor =
                  ACTIVITY_DOT_COLORS[idx % ACTIVITY_DOT_COLORS.length];
                const isLast = idx === data.recent_activity.length - 1;
                return (
                  <div
                    key={act.id || idx}
                    className="relative grid grid-cols-[12px_minmax(0,1fr)_auto] gap-3.5 items-start py-2.5"
                  >
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[5px] top-[24px] bottom-[-8px] w-px bg-[var(--line)]"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className="w-[11px] h-[11px] rounded-full mt-1.5 relative z-10"
                      style={{ backgroundColor: dotColor }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold text-[var(--ink)] leading-snug">
                        {humanizeAction(act.action || act.entity_type || "Platform event")}
                      </div>
                      <p className="text-[14px] text-[var(--muted)] mt-0.5 leading-snug">
                        {humanizeAction(act.description ?? "")}
                      </p>
                    </div>
                    <span className="text-[13.5px] text-[var(--muted)] whitespace-nowrap pt-0.5">
                      {act.time_ago}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
