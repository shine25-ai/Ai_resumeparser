import type { ReactNode } from "react";
import {
  BarChart3, Briefcase, Building2, Calendar, CreditCard, Database, FileClock, GitFork, Globe2, LayoutDashboard,
  Settings, Users, UserCog,
} from "lucide-react";

/**
 * The portal's menu, as in the HireLogics mockups: top-level items with sub-items. One list feeds the sidebar,
 * the breadcrumb and the Ctrl+K search, so they always agree.
 *
 * `perm` is the page permission a user needs (see app.core.permissions LEGACY_PAGES / PAGE_FOR). Paths may carry a
 * query (?tab=...), which also has to match for the item to be active.
 */

export interface NavChild {
  label: string;
  path: string;
  perm?: string;
}

export interface NavItem {
  key: string;
  label: string;
  path: string;
  icon: ReactNode;
  perm?: string;
  children?: NavChild[];
}

export interface NavUser {
  full_name?: string;
  email?: string;
  role?: string;
  permissions?: string[];
  company_id?: string;
  company_name?: string;
  is_superadmin?: boolean;
}

/** The super admin's own company (the platform's). */
export const PLATFORM_COMPANY_ID = "default";

export const isSuperAdmin = (u: NavUser | null) => !!u && (!!u.is_superadmin || u.role?.toLowerCase() === "superadmin");

/** The super admin working in the platform company sees the platform menu; inside a company, that company's menu. */
export const isPlatformMode = (u: NavUser | null) => isSuperAdmin(u) && (!u?.company_id || u.company_id === PLATFORM_COMPANY_ID);

const ROLE_LABELS: Record<string, string> = {
  superadmin: "Super Admin",
  admin: "Company Admin",
  hr_admin: "HR Admin",
  recruiter: "Recruiter",
  hiring_manager: "Hiring Manager",
  interviewer: "Interviewer",
  viewer: "Viewer",
  user: "User",
};

export const roleLabel = (role?: string) =>
  ROLE_LABELS[(role || "").toLowerCase()] || (role ? role.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "User");

const I = 16;

export const PLATFORM_NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", path: "/", icon: <LayoutDashboard size={I} />, perm: "dashboard" },
  { key: "companies", label: "Companies", path: "/companies", icon: <Building2 size={I} />, perm: "companies" },
  { key: "users", label: "Users", path: "/users", icon: <Users size={I} />, perm: "settings" },
  { key: "plans", label: "Plans & Billing", path: "/platform/plans", icon: <CreditCard size={I} />, perm: "companies" },
  { key: "masters", label: "Master Data", path: "/master-data", icon: <Database size={I} />, perm: "settings" },
  { key: "analytics", label: "Reports & Analytics", path: "/analytics", icon: <BarChart3 size={I} />, perm: "analytics" },
  { key: "audit", label: "Audit Logs", path: "/audit-log", icon: <FileClock size={I} />, perm: "audit-log" },
  { key: "platform-settings", label: "Platform Settings", path: "/settings", icon: <Settings size={I} />, perm: "settings" },
];

export const COMPANY_NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", path: "/", icon: <LayoutDashboard size={I} />, perm: "dashboard" },
  {
    key: "jobs", label: "Jobs & Openings", path: "/job-openings", icon: <Briefcase size={I} />, perm: "jobs:view",
    children: [
      { label: "All Job Openings", path: "/job-openings" },
      { label: "Create Job Opening", path: "/job-openings/new", perm: "jobs:create" },
      { label: "Job Templates", path: "/job-openings?view=templates" },
    ],
  },
  {
    key: "candidates", label: "Candidates", path: "/database", icon: <Users size={I} />, perm: "database",
    children: [
      { label: "All Candidates", path: "/database" },
      { label: "Applications", path: "/applications" },
      { label: "Upload Resumes", path: "/upload", perm: "upload" },
      { label: "Resume Templates", path: "/resume-templates", perm: "upload" },
      { label: "JD Match", path: "/jd-match", perm: "jd-match" },
      { label: "Skill Intelligence", path: "/skills", perm: "jd-match" },
    ],
  },
  {
    key: "interviews", label: "Interviews", path: "/interviews", icon: <Calendar size={I} />, perm: "interviews",
    children: [
      { label: "Interview Calendar", path: "/interviews/calendar" },
      { label: "Interview Panels", path: "/interviews/panels" },
      { label: "Evaluation & Scores", path: "/interviews/evaluations" },
    ],
  },
  {
    key: "pipeline",
    label: "Recruitment Pipeline",
    path: "/pipeline",
    icon: <GitFork size={I} />,
    perm: "pipeline",
    children: [
      { label: "Pipeline (Kanban)", path: "/pipeline" },
      { label: "Pipeline Analytics", path: "/pipeline?tab=analytics" },
      { label: "Stage Configuration", path: "/pipeline?tab=stages", perm: "pipeline:edit" },
    ],
  },
  {
    key: "career", label: "Career Page", path: "/career-page", icon: <Globe2 size={I} />, perm: "career-page",
    children: [
      { label: "Career Page Builder", path: "/career-page" },
      { label: "Add to Your Website", path: "/career-page/integrate" },
    ],
  },
  { key: "users", label: "Company Users", path: "/users", icon: <UserCog size={I} />, perm: "settings" },
  { key: "analytics", label: "Reports & Analytics", path: "/analytics", icon: <BarChart3 size={I} />, perm: "analytics" },
  { key: "audit", label: "Audit Log", path: "/audit-log", icon: <FileClock size={I} />, perm: "audit-log" },
  {
    key: "settings", label: "Settings", path: "/settings", icon: <Settings size={I} />, perm: "settings",
    children: [
      { label: "Company Settings", path: "/settings?tab=company" },
      { label: "Branding", path: "/settings?tab=branding" },
      { label: "Email Setup", path: "/settings?tab=config" },
      { label: "Email Templates", path: "/settings?tab=templates" },
      { label: "Interview Types", path: "/settings?tab=interviewTypes" },
      { label: "Master Data", path: "/settings?tab=masters" },
      { label: "Integrations", path: "/settings?tab=integration" },
    ],
  },
];

/** A super admin's extra item inside a company: back to the platform menu is in the company switcher. */
export const PLANS_ITEM: NavItem = {
  key: "plans", label: "Plans & Billing", path: "/platform/plans", icon: <CreditCard size={I} />, perm: "companies",
};

/** Read the signed-in user from localStorage. */
export function getStoredUser(): NavUser | null {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

/** Whether the user may open a page or perform an action needing `perm`. */
export function allowed(user: NavUser | null, perm?: string): boolean {
  if (!perm || !user) return true;
  const role = (user.role || "").toLowerCase();
  if (role === "admin" || role === "superadmin" || user.is_superadmin) return true;
  if (perm === "companies") return false;
  const perms = user.permissions || [];
  if (perms.length === 0) return role !== "viewer";
  // The old Interview Dashboard and Client Feedback permissions open the Interviews page.
  if (perm === "interviews" && (perms.includes("interview-dashboard") || perms.includes("client-feedback"))) return true;
  if (perm === "jobs:view" && perms.includes("upload")) return true;
  return perms.includes(perm);
}

export function menuFor(user: NavUser | null): NavItem[] {
  const items = isPlatformMode(user) ? PLATFORM_NAV : COMPANY_NAV;
  return items
    .filter((i) => allowed(user, i.perm))
    .map((i) => (i.children ? { ...i, children: i.children.filter((c) => allowed(user, c.perm || i.perm)) } : i));
}

/** True when `path` (which may carry ?query) is the current page. */
export function pathMatches(path: string, pathname: string, search: string): boolean {
  const [p, q] = path.split("?");
  if (p !== pathname) return false;
  const want = new URLSearchParams(q || "");
  const have = new URLSearchParams(search);
  let mismatch = false;
  want.forEach((v, k) => {
    if (have.get(k) !== v) mismatch = true;
  });
  if (mismatch) return false;
  // "/settings" with no tab is the first tab; "/job-openings" without ?view is the list.
  if (!q && (have.get("view") || (p === "/settings" && have.get("tab")))) return false;
  return true;
}

/** Extra pages that aren't menu items, for the breadcrumb. */
const EXTRA_TRAILS: { test: (p: string) => boolean; trail: (p: string) => string[] }[] = [
  { test: (p) => p.startsWith("/candidates/"), trail: () => ["Candidates", "Candidate Profile"] },
  { test: (p) => /^\/job-openings\/[^/]+\/edit$/.test(p), trail: () => ["Jobs & Openings", "Edit Job Opening"] },
  { test: (p) => p === "/resume-templates", trail: () => ["Candidates", "Resume Templates"] },
];

/** Breadcrumb trail for the current page, e.g. ["Companies", "Create Company"]. */
export function trailFor(items: NavItem[], pathname: string, search: string): string[] {
  for (const item of items) {
    for (const c of item.children || []) {
      if (pathMatches(c.path, pathname, search)) return c.label === item.label ? [item.label] : [item.label, c.label];
    }
  }
  for (const item of items) {
    if (pathMatches(item.path, pathname, search)) return [item.label];
  }
  for (const item of items) {
    const base = item.path.split("?")[0];
    if (base !== "/" && pathname === base) return [item.label];
  }
  const extra = EXTRA_TRAILS.find((e) => e.test(pathname));
  if (extra) return extra.trail(pathname);
  if (pathname === "/platform/plans") return ["Companies", "Plans & Billing"];
  return pathname === "/" ? ["Dashboard"] : [];
}

export interface PageMeta {
  title: string;
  subtitle: string;
}

const COMPANY_PAGE_META: Record<string, PageMeta> = {
  "/": {
    title: "Company Dashboard",
    subtitle: "Monitor recruitment activity, hiring progress and key performance metrics.",
  },
  "/job-openings": {
    title: "Jobs & Openings",
    subtitle: "Create, manage and track every job opening for your company.",
  },
  "/job-openings/new": {
    title: "Create Job Opening",
    subtitle: "Configure role details, requirements and interview rounds.",
  },
  "/database": {
    title: "Candidates",
    subtitle: "Candidate management, profiles and talent database.",
  },
  "/applications": {
    title: "Applications",
    subtitle: "Review and manage candidate applications across open positions.",
  },
  "/upload": {
    title: "Resume Parser",
    subtitle: "Upload resumes, verify AI-extracted data and update candidate profiles.",
  },
  "/resume-templates": {
    title: "Resume Templates",
    subtitle: "Manage standardized resume templates and export formats.",
  },
  "/jd-match": {
    title: "JD Match",
    subtitle: "Compare candidate profiles against job descriptions with AI scoring.",
  },
  "/skills": {
    title: "Skill Intelligence",
    subtitle: "Skill matrix, job matching and skill gap analysis.",
  },
  "/pipeline": {
    title: "Recruitment Pipeline",
    subtitle: "Move applications through configurable hiring stages.",
  },
  "/interviews": {
    title: "Interviews",
    subtitle: "Schedule interviews, manage panels and record evaluations.",
  },
  "/interviews/calendar": {
    title: "Interview Calendar",
    subtitle: "View and manage scheduled interview sessions.",
  },
  "/interviews/panels": {
    title: "Interview Panels",
    subtitle: "Configure interviewer panels and round assignments.",
  },
  "/interviews/evaluations": {
    title: "Evaluation & Scores",
    subtitle: "Record interview feedback, ratings and hiring recommendations.",
  },
  "/analytics": {
    title: "Reports & Analytics",
    subtitle: "Company-specific recruitment performance and insights.",
  },
  "/career-page": {
    title: "Career Page",
    subtitle: "Build, preview and publish your public career page.",
  },
  "/career-page/integrate": {
    title: "Add to Your Website",
    subtitle: "Embed your career page and open roles onto your company website.",
  },
  "/audit-log": {
    title: "Audit Log",
    subtitle: "Track administrative and recruitment actions in your workspace.",
  },
  "/settings": {
    title: "Settings",
    subtitle: "Company-specific configuration and preferences.",
  },
  "/users": {
    title: "Company Users",
    subtitle: "Manage users, roles and permissions for your company.",
  },
};

const PLATFORM_PAGE_META: Record<string, PageMeta> = {
  "/": {
    title: "Super Admin Dashboard",
    subtitle: "Monitor and manage your entire HireLogics recruitment platform.",
  },
  "/companies": {
    title: "Companies",
    subtitle: "Manage every tenant on the platform — lifecycle, admins, plans and career portals.",
  },
  "/companies/new": {
    title: "Create Company",
    subtitle: "Set up a new tenant, its administrators and its branded career page.",
  },
  "/platform/plans": {
    title: "Plans & Billing",
    subtitle: "Subscription plans, limits and tenant subscriptions.",
  },
  "/analytics": {
    title: "Reports",
    subtitle: "Platform-level analytics and company activity across all tenants.",
  },
  "/audit-log": {
    title: "Audit Logs",
    subtitle: "System-wide trail of administrative actions.",
  },
  "/settings": {
    title: "Settings",
    subtitle: "Global configuration, defaults and tenant policies.",
  },
  "/users": {
    title: "Users",
    subtitle: "Platform and tenant users across all companies.",
  },
  "/master-data": {
    title: "Master Data",
    subtitle: "Global taxonomies shared across all tenants.",
  },
};

/**
 * Pages rebuilt to the Figma layout: the shell header shows their big title and subtitle. Every other page still
 * draws its own heading, so the header shows only the breadcrumb there (no duplicated title). Add a route here when
 * its page is rebuilt and its own heading removed.
 */
export function usesShellTitle(pathname: string, user: NavUser | null): boolean {
  if (pathname === "/settings" || pathname === "/users" || pathname === "/master-data") return true;
  if (pathname !== "/") return false;
  return isPlatformMode(user) || String(user?.role || "").toLowerCase() !== "interviewer";
}

/** Derives page title and one-line subtitle from the current route and user mode. */
export function pageMetaFor(pathname: string, search: string, user: NavUser | null): PageMeta {
  const platform = isPlatformMode(user);
  const tab = new URLSearchParams(search).get("tab");

  if (pathname === "/" && !platform && String(user?.role || "").toLowerCase() === "interviewer") {
    return {
      title: user?.full_name ? `Welcome back, ${user.full_name}` : "Interviewer Dashboard",
      subtitle: "Your scheduled interview sessions and pending evaluations.",
    };
  }

  if (pathname === "/settings") {
    if (tab === "roles") {
      return platform
        ? { title: "Users", subtitle: "Platform and tenant users across all companies." }
        : { title: "Company Users", subtitle: "Manage users, roles and permissions for your company." };
    }
    if (platform && tab === "masters") {
      return { title: "Master Data", subtitle: "Global taxonomies shared across all tenants." };
    }
  }

  if (pathname.startsWith("/candidates/")) {
    return {
      title: "Candidate Profile",
      subtitle: "Full candidate profile, resume details, match scores and interview history.",
    };
  }

  if (/^\/job-openings\/[^/]+\/edit$/.test(pathname)) {
    return {
      title: "Edit Job Opening",
      subtitle: "Update job details, requirements and publishing settings.",
    };
  }

  const map = platform ? { ...COMPANY_PAGE_META, ...PLATFORM_PAGE_META } : COMPANY_PAGE_META;
  if (map[pathname]) return map[pathname];

  return {
    title: platform ? "Super Admin" : "HireLogics",
    subtitle: "AI-powered applicant tracking and recruitment management.",
  };
}
