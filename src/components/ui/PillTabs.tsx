import type { ReactNode } from "react";

export interface PillTabOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface PillTabsProps<T extends string> {
  options: PillTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: "inline" | "page";
  ariaLabel?: string;
  className?: string;
}

/** Rounded pill tab bar with dark active pill for in-card toggles or page-level tabs. */
export function PillTabs<T extends string>({
  options,
  value,
  onChange,
  variant = "inline",
  ariaLabel = "Tabs",
  className = "",
}: PillTabsProps<T>) {
  const isPage = variant === "page";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-[3px] rounded-full ${
        isPage
          ? "bg-[var(--surface)]/85 p-1 shadow-[var(--card-shadow)] border border-[var(--line)]/60"
          : "bg-[var(--hover-bg)] p-[3px]"
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-full transition-colors cursor-pointer ${
              isPage ? "min-h-[42px] px-5 text-[14.5px]" : "min-h-[36px] px-3.5 text-[13.5px]"
            } ${
              active
                ? "bg-[var(--brand)] text-white font-semibold shadow-xs"
                : "text-[var(--muted)] hover:text-[var(--ink)] font-medium"
            }`}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
