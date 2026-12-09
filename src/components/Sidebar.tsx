import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  LogOut,
  Pin,
  PinOff,
  Search,
  Undo2,
} from "lucide-react";
import { fetchAllCompanies, switchCompany, type Company } from "../utils/jobsApi";
import { DEFAULT_BRANDING, clearBrandingCache, useTheme } from "../theme/ThemeProvider";
import { loginPath } from "../theme/brandingCache";
import {
  PLATFORM_COMPANY_ID,
  allowed,
  isPlatformMode,
  isSuperAdmin,
  menuFor,
  pathMatches,
  type NavItem,
  type NavUser,
} from "./shell/navigation";

const COLLAPSED_KEY = "sidebar.collapsed";

const readUser = (): NavUser | null => {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};

/** Super admin: open another company's workspace, or go back to the platform. */
function CompanySwitcher({ user, collapsed }: { user: NavUser; collapsed: boolean }) {
  const [open, setOpen] = useState(false);
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 80, left: 96 });
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const platform = isPlatformMode(user);

  useEffect(() => {
    if (!open) return;
    if (!companies) fetchAllCompanies().then(setCompanies).catch(() => setCompanies([]));
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, companies]);

  const toggleOpen = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setCoords({
        top: Math.min(r.top, window.innerHeight - 340),
        left: r.right + 12,
      });
    }
    setOpen((v) => !v);
  };

  const go = async (id: string) => {
    setBusy(id);
    try {
      await switchCompany(id);
    } finally {
      setBusy(null);
    }
  };

  const label = platform ? "Super Admin" : user.company_name || "Company";
  const list = (companies || []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div ref={ref} className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={toggleOpen}
        aria-label={collapsed ? `Switch workspace (${label})` : "Switch workspace"}
        aria-expanded={open}
        title={collapsed ? `Switch workspace: ${label}` : "Switch workspace"}
        className={`group relative flex w-full items-center gap-2.5 min-h-[38px] rounded-[12px] border border-[var(--line)] bg-[var(--hover-bg)]/60 text-left text-[var(--ink)] transition-colors hover:bg-[var(--hover-bg)] cursor-pointer ${
          collapsed ? "justify-center px-0" : "px-3 py-1.5"
        }`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--pe)] text-[var(--bl)]">
          {platform ? <Crown size={15} /> : <Building2 size={15} />}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{label}</span>
            <ChevronDown size={14} className="shrink-0 text-[var(--muted)]" />
          </>
        )}
      </button>

      {open && (
        <div
          style={collapsed ? { top: Math.max(12, coords.top), left: coords.left } : undefined}
          className={`${
            collapsed ? "fixed z-[70] w-64" : "absolute left-0 top-full z-[70] mt-1.5 w-64"
          } overflow-hidden rounded-[18px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-[var(--card-shadow)]`}
        >
          <div className="border-b border-[var(--line)] p-2">
            <label className="flex items-center gap-2 rounded-[10px] bg-[var(--hover-bg)] px-2.5 py-1.5 text-xs text-[var(--muted)]">
              <Search size={13} />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Find a company"
                className="w-full bg-transparent text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
              />
            </label>
          </div>
          <div className="max-h-72 overflow-y-auto py-1">
            <button
              type="button"
              disabled={platform || busy !== null}
              onClick={() => go(PLATFORM_COMPANY_ID)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--hover-bg)] disabled:cursor-default cursor-pointer"
            >
              <Crown size={14} className="text-amber-500 shrink-0" />
              <span className="flex-1 font-semibold">Super Admin (platform)</span>
              {platform && <Check size={14} className="text-[var(--lm)] shrink-0" />}
            </button>
            {companies === null ? (
              <p className="px-3 py-2 text-xs text-[var(--muted)]">Loading…</p>
            ) : (
              list
                .filter((c) => c.id !== PLATFORM_COMPANY_ID)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy !== null || c.id === user.company_id || !c.is_active}
                    onClick={() => go(c.id)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--hover-bg)] disabled:cursor-default disabled:opacity-60 cursor-pointer"
                    title={c.is_active ? `Open ${c.name}'s workspace` : "This workspace is turned off"}
                  >
                    <Building2 size={14} className="text-[var(--muted)] shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {c.id === user.company_id && <Check size={14} className="text-[var(--lm)] shrink-0" />}
                  </button>
                ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface FloatingPos {
  top: number;
  left: number;
}

function CollapsedNavItem({
  item,
  active,
  pathname,
  search,
}: {
  item: NavItem;
  active: boolean;
  pathname: string;
  search: string;
}) {
  const children = item.children || [];
  const hasChildren = children.length > 0;
  const [flyoutOpen, setFlyoutOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [pos, setPos] = useState<FloatingPos>({ top: 0, left: 0 });
  const linkRef = useRef<HTMLAnchorElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | null>(null);

  const clearTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const computePos = () => {
    const el = hasChildren ? btnRef.current : linkRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const maxTop = Math.max(12, window.innerHeight - (hasChildren ? Math.min(340, children.length * 40 + 64) : 48));
    setPos({
      top: Math.min(r.top + (hasChildren ? 0 : r.height / 2), maxTop),
      left: r.right + 12,
    });
  };

  useEffect(() => {
    setFlyoutOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!flyoutOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setFlyoutOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFlyoutOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [flyoutOpen]);

  const baseClass = `relative flex items-center justify-center w-full min-h-[40px] rounded-[12px] transition-colors cursor-pointer ${
    active
      ? "bg-[var(--brand)] text-white shadow-[0_10px_20px_-10px_rgba(0,0,0,0.45)]"
      : "text-[var(--ink)] hover:bg-[var(--hover-bg)]"
  }`;

  if (!hasChildren) {
    return (
      <div
        ref={wrapRef}
        onMouseEnter={() => {
          computePos();
          setTooltipOpen(true);
        }}
        onMouseLeave={() => setTooltipOpen(false)}
      >
        <NavLink
          ref={linkRef}
          to={item.path}
          end={item.path === "/"}
          aria-label={item.label}
          className={baseClass}
        >
          <span className="shrink-0">{item.icon}</span>
        </NavLink>
        {tooltipOpen && (
          <div
            role="tooltip"
            style={{ top: pos.top, left: pos.left, transform: "translateY(-50%)" }}
            className="pointer-events-none fixed z-[70] whitespace-nowrap rounded-[10px] bg-[var(--dark-pill)] px-3.5 py-1.5 text-[14px] font-medium text-white shadow-lg"
          >
            {item.label}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      onMouseEnter={() => {
        clearTimer();
        computePos();
        setFlyoutOpen(true);
      }}
      onMouseLeave={() => {
        clearTimer();
        closeTimer.current = window.setTimeout(() => setFlyoutOpen(false), 120);
      }}
    >
      <button
        ref={btnRef}
        type="button"
        aria-label={item.label}
        aria-expanded={flyoutOpen}
        aria-haspopup="menu"
        onClick={() => {
          computePos();
          setFlyoutOpen((v) => !v);
        }}
        className={baseClass}
      >
        <span className="shrink-0">{item.icon}</span>
      </button>

      {flyoutOpen && (
        <div
          role="menu"
          aria-label={item.label}
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-[70] min-w-[216px] rounded-[18px] border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-[var(--card-shadow)]"
        >
          <div className="px-3 py-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)] border-b border-[var(--line)] mb-1">
            {item.label}
          </div>
          <div className="space-y-0.5">
            {children.map((c) => {
              const on = pathMatches(c.path, pathname, search);
              return (
                <Link
                  key={c.path}
                  to={c.path}
                  role="menuitem"
                  onClick={() => setFlyoutOpen(false)}
                  className={`flex items-center justify-between rounded-[12px] px-3 py-2 text-[13.5px] font-medium transition-colors ${
                    on
                      ? "bg-[var(--brand)] text-white font-semibold"
                      : "text-[var(--ink)] hover:bg-[var(--hover-bg)]"
                  }`}
                >
                  <span className="truncate">{c.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function NavGroup({
  item,
  collapsed,
  pathname,
  search,
}: {
  item: NavItem;
  collapsed: boolean;
  pathname: string;
  search: string;
}) {
  const children = item.children || [];
  const childActive = children.some((c) => pathMatches(c.path, pathname, search));
  const selfActive =
    pathMatches(item.path, pathname, search) ||
    (item.path.split("?")[0] !== "/" && pathname.startsWith(item.path.split("?")[0] + "/"));
  const settingsFallbackActive =
    (item.key === "platform-settings" || item.key === "settings") &&
    pathname === "/settings";
  const active = childActive || selfActive || settingsFallbackActive;
  const [open, setOpen] = useState(active);

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  if (collapsed) {
    return <CollapsedNavItem item={item} active={active} pathname={pathname} search={search} />;
  }

  const row =
    "flex w-full items-center gap-3 min-h-[48px] rounded-[16px] px-3.5 text-[14.5px] font-medium whitespace-nowrap transition-colors cursor-pointer";

  if (!children.length) {
    return (
      <NavLink
        to={item.path}
        end={item.path === "/"}
        className={() =>
          `${row} ${
            active
              ? "bg-[var(--brand)] text-white font-semibold shadow-[0_12px_24px_-10px_rgba(0,0,0,0.45)]"
              : "text-[var(--ink)] hover:bg-[var(--hover-bg)]"
          }`
        }
      >
        <span className="shrink-0">{item.icon}</span>
        <span className="truncate">{item.label}</span>
      </NavLink>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`${row} ${
          active && !open
            ? "bg-[var(--brand)] text-white font-semibold shadow-[0_12px_24px_-10px_rgba(0,0,0,0.45)]"
            : active
              ? "bg-[var(--hover-bg)] text-[var(--ink)] font-semibold"
              : "text-[var(--ink)] hover:bg-[var(--hover-bg)]"
        }`}
      >
        <span className="shrink-0">{item.icon}</span>
        <span className="flex-1 truncate text-left">{item.label}</span>
        {open ? (
          <ChevronDown size={14} className="opacity-70 shrink-0" />
        ) : (
          <ChevronRight size={14} className="opacity-70 shrink-0" />
        )}
      </button>
      {open && (
        <div className="mt-1 space-y-0.5 pl-9">
          {children.map((c) => {
            const on = pathMatches(c.path, pathname, search);
            return (
              <Link
                key={c.path}
                to={c.path}
                className={`block truncate rounded-[12px] px-3 py-1.5 text-[13.5px] transition-colors ${
                  on
                    ? "bg-[var(--brand)] text-white font-semibold"
                    : "text-[var(--muted)] hover:bg-[var(--hover-bg)] hover:text-[var(--ink)]"
                }`}
              >
                {c.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Sidebar() {
  const { branding, logo } = useTheme();
  // White-label (plan §3): the rail stays white for the default look; a company's own sidebar colour paints it.
  const railClass =
    (branding.colors.sidebar_bg || "").toLowerCase() !== DEFAULT_BRANDING.colors.sidebar_bg.toLowerCase() ? "brand-rail" : "";
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [user] = useState<NavUser | null>(readUser);

  // Collapsed (76px icon rail) is the default matching the prototype; "0" = pinned (236px).
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSED_KEY) !== "0";
    } catch {
      return true;
    }
  });

  const [pinTooltip, setPinTooltip] = useState(false);
  const [logoutTooltip, setLogoutTooltip] = useState(false);
  const [pinPos, setPinPos] = useState<FloatingPos>({ top: 0, left: 0 });
  const [logoutPos, setLogoutPos] = useState<FloatingPos>({ top: 0, left: 0 });
  const pinRef = useRef<HTMLButtonElement>(null);
  const logoutRef = useRef<HTMLButtonElement>(null);

  const toggle = () => {
    setCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // preference only
      }
      return next;
    });
  };

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    clearBrandingCache();
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    navigate(loginPath());
  };

  const items = useMemo(() => menuFor(user), [user]);
  const platform = isPlatformMode(user);
  const superAdmin = isSuperAdmin(user);

  const brandDisplayName = branding.app_name || (platform ? "HireLogics" : user?.company_name || "HireLogics");
  const brandInitial = (brandDisplayName || "H").trim().charAt(0).toUpperCase();

  return (
    <>
      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Main"
        className={`fixed inset-x-0 bottom-0 z-40 flex justify-between gap-1 overflow-x-auto border-t border-[var(--line)] bg-[var(--surface)] px-1.5 py-1.5 [scrollbar-width:none] md:hidden ${railClass}`}
      >
        {items.map((item) => (
          <NavLink
            key={item.key}
            to={item.path}
            end={item.path === "/"}
            className={({ isActive }) =>
              `flex min-w-[64px] shrink-0 flex-col items-center gap-0.5 rounded-[12px] px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive ? "bg-[var(--brand)] text-white" : "text-[var(--muted)]"
              }`
            }
          >
            {item.icon}
            <span className="max-w-[64px] truncate">
              {item.label === "Dashboard" ? "Home" : item.label.split(" ")[0]}
            </span>
          </NavLink>
        ))}
      </nav>

      {/* Desktop floating rail sidebar */}
      <aside
        aria-label="Main navigation"
        className={`hidden md:flex flex-col gap-[12px] sticky top-6 self-start h-[calc(100vh-48px)] max-h-[960px] z-40 transition-[width] duration-200 shrink-0 ${
          collapsed ? "w-[60px]" : "w-[236px]"
        }`}
      >
        {/* Top brand logo tile */}
        <Link
          to="/"
          aria-label={`${brandDisplayName} home`}
          className={`h-[46px] shrink-0 flex items-center gap-3 rounded-[14px] ${collapsed ? "justify-center" : "pl-[6px]"}`}
        >
          <span className="w-[42px] h-[42px] rounded-[13px] bg-[var(--brand)] text-white grid place-items-center font-bold text-[18px] shrink-0 overflow-hidden shadow-sm">
            {logo ? (
              <img src={logo} alt={brandDisplayName} className="h-full w-full object-contain bg-white p-1" />
            ) : (
              brandInitial
            )}
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 truncate font-bold text-[19px] text-[var(--ink)]">
              {brandDisplayName}
            </span>
          )}
        </Link>

        {/* Main white floating rail */}
        <nav
          aria-label="Main"
          className={`flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-[22px] bg-[var(--surface)] p-[8px] shadow-[var(--card-shadow)] flex flex-col gap-0.5 ${railClass}`}
        >
          {/* Pin / unpin toggle */}
          <button
            ref={pinRef}
            type="button"
            onClick={toggle}
            aria-pressed={!collapsed}
            aria-label={collapsed ? "Pin sidebar" : "Unpin sidebar"}
            onMouseEnter={() => {
              if (collapsed && pinRef.current) {
                const r = pinRef.current.getBoundingClientRect();
                setPinPos({ top: r.top + r.height / 2, left: r.right + 12 });
                setPinTooltip(true);
              }
            }}
            onMouseLeave={() => setPinTooltip(false)}
            className={`flex items-center gap-3 w-full min-h-[32px] rounded-[10px] text-[var(--muted)] hover:bg-[var(--hover-bg)] hover:text-[var(--ink)] transition-colors mb-0.5 cursor-pointer ${
              collapsed ? "justify-center" : "justify-start px-3.5"
            }`}
          >
            {collapsed ? <Pin size={13} /> : <PinOff size={13} />}
            {!collapsed && <span className="text-[14px] font-medium">Unpin sidebar</span>}
          </button>
          {collapsed && pinTooltip && (
            <div
              role="tooltip"
              style={{ top: pinPos.top, left: pinPos.left, transform: "translateY(-50%)" }}
              className="pointer-events-none fixed z-[70] whitespace-nowrap rounded-[10px] bg-[var(--dark-pill)] px-3.5 py-1.5 text-[14px] font-medium text-white shadow-lg"
            >
              Pin sidebar
            </div>
          )}

          {/* Super Admin workspace switcher */}
          {superAdmin && user && (
            <div className="mb-1">
              <CompanySwitcher user={user} collapsed={collapsed} />
              {!platform && !collapsed && (
                <button
                  type="button"
                  onClick={() => switchCompany(PLATFORM_COMPANY_ID)}
                  className="mt-1.5 flex w-full items-center justify-center gap-1 text-[11.5px] font-semibold text-[var(--bl)] hover:underline cursor-pointer"
                >
                  <Undo2 size={11} /> Back to the platform
                </button>
              )}
            </div>
          )}

          {/* Nav items */}
          {items.map((item) => (
            <NavGroup
              key={item.key}
              item={item}
              collapsed={collapsed}
              pathname={pathname}
              search={search}
            />
          ))}

          {superAdmin && !platform && allowed(user, "companies") && (
            <NavLink
              to="/companies"
              aria-label="All companies"
              className={({ isActive }) =>
                `mt-1 flex items-center gap-3 w-full min-h-[40px] rounded-[12px] text-[14.5px] font-medium transition-colors ${
                  collapsed ? "justify-center" : "px-3.5"
                } ${
                  isActive
                    ? "bg-[var(--brand)] text-white font-semibold"
                    : "text-[var(--ink)] hover:bg-[var(--hover-bg)]"
                }`
              }
            >
              <Building2 size={16} />
              {!collapsed && <span className="truncate">All companies</span>}
            </NavLink>
          )}
        </nav>

        {/* Bottom small white rail with Logout */}
        <nav
          aria-label="Account"
          className={`shrink-0 rounded-[22px] bg-[var(--surface)] p-[8px] shadow-[var(--card-shadow)] flex flex-col ${railClass}`}
        >
          <button
            ref={logoutRef}
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            onMouseEnter={() => {
              if (collapsed && logoutRef.current) {
                const r = logoutRef.current.getBoundingClientRect();
                setLogoutPos({ top: r.top + r.height / 2, left: r.right + 12 });
                setLogoutTooltip(true);
              }
            }}
            onMouseLeave={() => setLogoutTooltip(false)}
            className={`flex items-center gap-3 w-full min-h-[40px] rounded-[12px] text-[14.5px] font-medium text-[var(--ink)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer ${
              collapsed ? "justify-center" : "justify-start px-3.5"
            }`}
          >
            <LogOut size={16} />
            {!collapsed && <span>Logout</span>}
          </button>
          {collapsed && logoutTooltip && (
            <div
              role="tooltip"
              style={{ top: logoutPos.top, left: logoutPos.left, transform: "translateY(-50%)" }}
              className="pointer-events-none fixed z-[70] whitespace-nowrap rounded-[10px] bg-[var(--dark-pill)] px-3.5 py-1.5 text-[14px] font-medium text-white shadow-lg"
            >
              Logout
            </div>
          )}
        </nav>
      </aside>
    </>
  );
}
