import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { Card, CardHeader } from "../ui";

export interface DistributionSlice {
  name: string;
  percentage?: string;
  count: number;
  color: string;
}

interface CandidateMixCardProps {
  statusData: DistributionSlice[];
  seniorityDistribution: DistributionSlice[];
  domainDistribution: DistributionSlice[];
  loading?: boolean;
}

const FALLBACK_COLORS = ["#507DA5", "#638B79", "#A57D94", "#C18A62", "#343B46", "#7aa7cf", "#7fb39c", "#94a3b8"];

function MiniDonut({
  title,
  items,
}: {
  title: string;
  items: DistributionSlice[];
}) {
  const nonZero = (items || []).filter((item) => (item.count || 0) > 0);
  const total = nonZero.reduce((sum, item) => sum + (item.count || 0), 0);

  return (
    <div className="rounded-[15px] border border-[var(--line)] bg-[var(--hover-bg)]/45 p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[14px] font-semibold text-[var(--ink)]">{title}</h3>
        {total > 0 && (
          <span className="text-[12px] font-medium text-[var(--muted)] tabular-nums">
            {total.toLocaleString()} total
          </span>
        )}
      </div>

      {total === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-center text-xs text-[var(--muted)]">
          No {title.toLowerCase()} data yet.
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <div className="relative w-28 h-28 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZero}
                  cx="50%"
                  cy="50%"
                  innerRadius={30}
                  outerRadius={48}
                  paddingAngle={2}
                  dataKey="count"
                  nameKey="name"
                >
                  {nonZero.map((entry, idx) => (
                    <Cell
                      key={`${entry.name}-${idx}`}
                      fill={entry.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [`${Number(value).toLocaleString()}`, String(name)]}
                  contentStyle={{
                    backgroundColor: "var(--surface)",
                    borderRadius: "12px",
                    border: "1px solid var(--line)",
                    fontSize: "12px",
                    color: "var(--ink)",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-sm font-bold text-[var(--ink)] leading-tight tabular-nums">
                {total.toLocaleString()}
              </span>
              <span className="text-[10px] text-[var(--muted)]">Total</span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5 text-xs max-h-32 overflow-y-auto pr-1">
            {nonZero.map((item, idx) => {
              const color = item.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
              const pct = item.percentage || `${Math.round((item.count / total) * 100)}%`;
              return (
                <div key={`${item.name}-${idx}`} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 min-w-0 text-[var(--ink-2)] font-medium">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="truncate" title={item.name}>
                      {item.name}
                    </span>
                  </span>
                  <span className="font-semibold text-[var(--ink)] shrink-0 tabular-nums">
                    {item.count.toLocaleString()} <span className="font-normal text-[var(--muted)]">({pct})</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function CandidateMixCard({
  statusData,
  seniorityDistribution,
  domainDistribution,
  loading = false,
}: CandidateMixCardProps) {
  const hasAny =
    statusData.some((s) => (s.count || 0) > 0) ||
    seniorityDistribution.some((s) => (s.count || 0) > 0) ||
    domainDistribution.some((s) => (s.count || 0) > 0);

  return (
    <Card>
      <CardHeader
        title="Candidate Mix"
        subtitle="Breakdown by hiring status, seniority level, and domain specialization"
      />

      {!loading && !hasAny ? (
        <div className="py-10 text-center text-sm text-[var(--muted)]">
          No candidate distribution data recorded for this period yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MiniDonut title="Status" items={statusData} />
          <MiniDonut title="Seniority" items={seniorityDistribution} />
          <MiniDonut title="Domain" items={domainDistribution} />
        </div>
      )}
    </Card>
  );
}
