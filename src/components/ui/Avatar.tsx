const PASTEL_BACKGROUNDS = [
  "var(--pe)",
  "var(--pk)",
  "var(--mt)",
  "var(--pc)",
  "var(--lv)",
];

/** Extracts up to 2 uppercase initials from a person or company name. */
export function initialsOf(name?: string | null, fallback = "U"): string {
  const clean = (name || "").trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export interface AvatarProps {
  name?: string | null;
  src?: string | null;
  size?: "sm" | "md" | "lg";
  shape?: "circle" | "rounded";
  variant?: "gradient" | "pastel";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps["size"]>, string> = {
  sm: "w-9 h-9 text-[12.5px]",
  md: "w-10 h-10 text-[13.5px]",
  lg: "w-11 h-11 text-[14.5px]",
};

/** Initials avatar circle or rounded company tile with prototype pastel palette. */
export function Avatar({
  name,
  src,
  size = "md",
  shape = "circle",
  variant = "pastel",
  className = "",
}: AvatarProps) {
  const shapeClass = shape === "circle" ? "rounded-full" : "rounded-[12px]";
  const tintIndex = (name || "").length % PASTEL_BACKGROUNDS.length;

  if (src) {
    return (
      <img
        src={src}
        alt={name || ""}
        className={`${SIZE_CLASSES[size]} ${shapeClass} object-cover shrink-0 border border-[var(--line)] bg-[var(--surface)] ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} ${shapeClass} grid place-items-center font-bold text-[var(--ink)] shrink-0 select-none ${
        variant === "gradient"
          ? "bg-gradient-to-br from-[var(--pe)] to-[var(--pk)]"
          : ""
      } ${className}`}
      style={variant === "pastel" ? { backgroundColor: PASTEL_BACKGROUNDS[tintIndex] } : undefined}
    >
      {initialsOf(name)}
    </span>
  );
}
