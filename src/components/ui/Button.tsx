import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "link" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "rounded-full bg-[var(--brand)] text-white hover:opacity-90 shadow-[var(--card-shadow)]",
  secondary:
    "rounded-full bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] hover:bg-[var(--hover-bg)] shadow-[var(--card-shadow)]",
  link:
    "text-[var(--ink)] underline decoration-[var(--bl)]/55 underline-offset-4 hover:text-[var(--bl)] px-0.5 py-1",
  ghost:
    "rounded-[12px] text-[var(--muted)] hover:bg-[var(--hover-bg)] hover:text-[var(--ink)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[38px] px-4 text-[13.5px]",
  md: "min-h-[44px] px-5 text-[14.5px]",
  lg: "min-h-[48px] px-[22px] text-[15px]",
};

/** Returns Tailwind classes for styling buttons and Link elements consistently. */
export function buttonClasses(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  className = ""
): string {
  const sizing = variant === "link" ? "text-[14.5px]" : SIZE_CLASSES[size];
  return `${BASE} ${VARIANT_CLASSES[variant]} ${sizing} ${className}`.trim();
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

/** Pill-styled action button matching the prototype primary/secondary/link variants. */
export function Button({
  variant = "secondary",
  size = "md",
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={buttonClasses(variant, size, className)} {...rest}>
      {children}
    </button>
  );
}
