import type { ReactNode } from "react";

export type KpiTone = "blue" | "mint" | "peach" | "mauve" | "teal" | "coral";

const TONE_VARS: Record<KpiTone, { bg: string; fg: string }> = {
  blue: { bg: "var(--kpi-blue-bg)", fg: "var(--kpi-blue-fg)" },
  mint: { bg: "var(--kpi-green-bg)", fg: "var(--kpi-green-fg)" },
  peach: { bg: "var(--kpi-peach-bg)", fg: "var(--kpi-peach-fg)" },
  mauve: { bg: "var(--kpi-mauve-bg)", fg: "var(--kpi-mauve-fg)" },
  teal: { bg: "var(--kpi-teal-bg)", fg: "var(--kpi-teal-fg)" },
  coral: { bg: "var(--kpi-coral-bg)", fg: "var(--kpi-coral-fg)" },
};

export interface KpiCardProps {
  label: string;
  value: string | number;
  unit?: string;
  caption?: string;
  delta?: ReactNode;
  icon: ReactNode;
  tone?: KpiTone;
  className?: string;
}

/** Metric card with a pastel header strip, tabular figure, and optional unit/caption/delta. */
export function KpiCard({
  label,
  value,
  unit,
  caption,
  delta,
  icon,
  tone = "blue",
  className = "",
}: KpiCardProps) {
  const palette = TONE_VARS[tone];

  return (
    <div
      className={`flex flex-col min-h-[126px] p-[5px] rounded-[15px] bg-[var(--surface)] border border-[var(--line)] shadow-[var(--kpi-shadow)] ${className}`}
    >
      <div
        className="flex items-center gap-[7px] min-h-[40px] px-[10px] py-[5px] rounded-[10px] text-[13.5px] leading-[1.2] font-semibold"
        style={{ backgroundColor: palette.bg, color: palette.fg }}
      >
        <span className="shrink-0 flex items-center justify-center">{icon}</span>
        <span className="min-w-0 truncate">{label}</span>
      </div>

      <div className="flex flex-col flex-1 px-[8px] pt-[9px] pb-[6px]">
        <div className="text-[27px] leading-[1.15] font-medium tracking-[-0.015em] text-[var(--ink-2)] tabular-nums">
          {value}
          {unit && (
            <span className="ml-1 text-[15px] font-medium text-[var(--muted)] tracking-normal">
              {unit}
            </span>
          )}
        </div>

        {(caption || delta) && (
          <div
            className={`mt-auto pt-1 flex items-center gap-1.5 text-[12.5px] leading-[1.3] text-[var(--muted)] ${
              caption && delta ? "justify-between" : "justify-start"
            }`}
          >
            {caption && <span className="truncate">{caption}</span>}
            {delta && <span className="shrink-0">{delta}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Responsive 6 -> 3 -> 2 column grid for KPI cards. */
export function KpiRow({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-[14px] ${className}`}>
      {children}
    </div>
  );
}
