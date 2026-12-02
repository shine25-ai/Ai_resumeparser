import type { ReactNode } from "react";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral" | "dark";

const TONE_CLASSES: Record<StatusTone, string> = {
  success: "bg-[var(--mt)] text-[#3A6350] dark:text-[#6ee7b7]",
  warning: "bg-[var(--pc)] text-[#7A4F30] dark:text-[#fdba74]",
  danger: "bg-[var(--pk)] text-[#764C64] dark:text-[#f9a8d4]",
  info: "bg-[var(--pe)] text-[#38597D] dark:text-[#93c5fd]",
  neutral: "bg-[var(--lv)] text-[var(--ink-2)]",
  dark: "bg-[var(--brand)] text-white",
};

const AUTO_TONE_MAP: Record<string, StatusTone> = {
  active: "success",
  open: "success",
  selected: "success",
  offer: "success",
  "offer extended": "success",
  hired: "success",
  completed: "success",
  published: "success",
  paid: "success",
  connected: "success",
  interview: "warning",
  interviewing: "warning",
  "interview scheduled": "warning",
  "on hold": "warning",
  pending: "warning",
  "past due": "danger",
  inactive: "danger",
  rejected: "danger",
  closed: "danger",
  cancelled: "danger",
  shortlisted: "info",
  interviewed: "info",
  scheduled: "info",
  invited: "info",
  "pending approval": "info",
  trial: "info",
  growth: "info",
  business: "success",
  enterprise: "dark",
  starter: "neutral",
  applied: "neutral",
  screening: "neutral",
  screened: "neutral",
  draft: "neutral",
  withdrawn: "neutral",
  archived: "neutral",
};

export function inferStatusTone(status: string): StatusTone {
  const key = status.trim().toLowerCase();
  if (AUTO_TONE_MAP[key]) return AUTO_TONE_MAP[key];
  if (key.includes("round") || key.includes("panel") || key.includes("review")) return "info";
  if (key.includes("interview")) return "warning";
  if (key.includes("offer") || key.includes("hire") || key.includes("select")) return "success";
  if (key.includes("reject") || key.includes("cancel") || key.includes("inact")) return "danger";
  return "neutral";
}

interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Pastel status pill with optional leading dot indicator. */
export function StatusPill({
  label,
  tone,
  dot = true,
  className = "",
  children,
}: StatusPillProps) {
  const resolvedTone = tone ?? inferStatusTone(label);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 text-[12.5px] font-semibold whitespace-nowrap ${
        dot ? "rounded-full" : "rounded-[8px]"
      } ${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {dot && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />}
      <span>{children ?? label}</span>
    </span>
  );
}
