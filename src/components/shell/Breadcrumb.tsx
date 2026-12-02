import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight, Home } from "lucide-react";
import { menuFor, trailFor, type NavUser } from "./navigation";

const readUser = (): NavUser | null => {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};

/** Home > Companies > Create Company, shown in the header on nested pages (top-level pages draw their own heading). */
export default function Breadcrumb() {
  const { pathname, search } = useLocation();
  const items = useMemo(() => menuFor(readUser()), []);
  const trail = trailFor(items, pathname, search);
  // Only real sub-pages (/companies/new, /interviews/calendar, /candidates/:id); tabs of one page have their own.
  if (pathname.split("/").filter(Boolean).length < 2 || trail.length <= 1) return null;
  const parentPath = items.find((i) => i.label === trail[0])?.path;
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[14px] text-[var(--muted)]">
      <Link to="/" className="hover:text-[var(--ink)]" aria-label="Home">
        <Home size={14} />
      </Link>
      {trail.map((label, i) => (
        <span key={label} className="flex items-center gap-1.5">
          <ChevronRight size={13} className="opacity-50" />
          {i < trail.length - 1 && parentPath ? (
            <Link to={parentPath} className="hover:text-[var(--ink)]">{label}</Link>
          ) : (
            <span className={i === trail.length - 1 ? "font-semibold text-[var(--ink)]" : ""}>{label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
