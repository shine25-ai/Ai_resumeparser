import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
}

/** Elevated surface card matching the prototype's 20px radius and soft shadow. */
export function Card({ children, className = "" }: CardProps) {
  return (
    <section
      className={`min-w-0 rounded-[var(--card-radius)] border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--card-shadow)] flex flex-col ${className}`}
    >
      {children}
    </section>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

/** Card header with 22px semibold title, muted subtitle, and optional right-side actions. */
export function CardHeader({ title, subtitle, actions, className = "" }: CardHeaderProps) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 mb-4 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[20px] sm:text-[22px] leading-[1.32] font-semibold tracking-[-0.01em] text-[var(--ink)]">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-[14px] leading-snug text-[var(--muted)]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
    </div>
  );
}

interface CardFooterProps {
  children: ReactNode;
  className?: string;
}

/** Subtle top-bordered card footer for summary metrics, legends, or view-all links. */
export function CardFooter({ children, className = "" }: CardFooterProps) {
  return (
    <div
      className={`mt-3.5 pt-3.5 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-[14px] text-[var(--muted)] ${className}`}
    >
      {children}
    </div>
  );
}
