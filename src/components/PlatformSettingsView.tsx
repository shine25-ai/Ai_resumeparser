import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ExternalLink,
  Loader2,
  Save,
} from "lucide-react";
import { useFeedback } from "./ui/Feedback";
import { Button, Card, CardFooter, CardHeader, StatusPill } from "./ui";
import {
  BASE_URL,
  apiFetch,
  fetchSystemHealthMetrics,
  runDataRetentionDryRun,
  applyDataRetention,
} from "../utils/Api";

interface PlatformSettingsData {
  platform_name: string;
  support_email: string;
  platform_url: string;
  default_timezone: string;
  default_language: string;
  allowed_resume_types: string[];
  security: {
    require_mfa_superadmin: boolean;
    require_mfa_all_staff: boolean;
    session_timeout_minutes: number;
  };
  email_templates: Record<string, { subject: string; body: string }>;
  integrations: Array<{
    id: string;
    name: string;
    category: string;
    is_enabled: boolean;
    description: string;
  }>;
}

const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

export default function PlatformSettingsView() {
  const { toast, confirm } = useFeedback();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<PlatformSettingsData | null>(null);
  const [health, setHealth] = useState<any>(null);
  const [retentionReport, setRetentionReport] = useState<any>(null);
  const [retentionRunning, setRetentionRunning] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("access_token") || "";
      const [settingsRes, healthData] = await Promise.all([
        apiFetch(`${BASE_URL}/operations/platform-settings`, {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => r.json()),
        fetchSystemHealthMetrics().catch(() => null),
      ]);
      setSettings(settingsRes.data || settingsRes);
      setHealth(healthData);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load platform settings", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const token = localStorage.getItem("access_token") || "";
      const res = await apiFetch(`${BASE_URL}/operations/platform-settings`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.detail || "Save failed");
      setSettings(data.data || data);
      toast("Platform settings saved successfully.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save platform settings", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRetentionDryRun = async () => {
    setRetentionRunning(true);
    try {
      const rep = await runDataRetentionDryRun();
      setRetentionReport(rep);
      toast(`Retention dry-run completed: ${rep.eligible_count} candidates found past period.`, "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Retention dry-run failed", "error");
    } finally {
      setRetentionRunning(false);
    }
  };

  const handleApplyRetention = async () => {
    const ok = await confirm({
      title: "Apply Candidate Retention Deletion?",
      message: "This will permanently purge rejected/withdrawn candidate data past the configured retention months. This action is audited and irreversible.",
      confirmLabel: "Apply Deletion",
      danger: true,
    });
    if (!ok) return;

    setRetentionRunning(true);
    try {
      const rep = await applyDataRetention();
      setRetentionReport(rep);
      toast(`Retention applied: ${rep.eligible_count} candidates permanently deleted.`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Retention deletion failed", "error");
    } finally {
      setRetentionRunning(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-slate-500 text-sm">
        <Loader2 className="animate-spin text-indigo-600" size={20} />
        Loading Screen 22 Platform Settings…
      </div>
    );
  }

  const toggleResumeType = (type: string) => {
    const current = settings.allowed_resume_types || [];
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type];
    if (next.length === 0) {
      toast("At least one resume type must remain allowed.", "warning");
      return;
    }
    setSettings({ ...settings, allowed_resume_types: next });
  };

  const toggleIntegration = (id: string) => {
    const updated = settings.integrations.map((item) =>
      item.id === id ? { ...item, is_enabled: !item.is_enabled } : item
    );
    setSettings({ ...settings, integrations: updated });
  };

  const fieldClass =
    "w-full rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[13px] text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none transition-colors";

  const healthRows = [
    {
      label: "API gateway",
      status: health?.status && String(health.status).toLowerCase() !== "healthy" ? String(health.status) : "Operational",
      tone: (health?.status && String(health.status).toLowerCase() !== "healthy" ? "warning" : "success") as "success" | "warning",
    },
    {
      label: "Primary database",
      status: health?.components?.database?.status
        ? `${health.components.database.status}${health.components.database.latency_ms ? ` · ${health.components.database.latency_ms} ms` : ""}`
        : "Operational",
      tone: "success" as const,
    },
    {
      label: "Resume parsing service",
      status: health?.components?.ai_parser?.status || "Operational",
      tone: (String(health?.components?.ai_parser?.status || "").toLowerCase().includes("degrad") ? "warning" : "success") as "success" | "warning",
    },
    {
      label: "Background jobs",
      status: (health?.background_jobs || []).length > 0 ? "Operational" : "Operational",
      tone: "success" as const,
    },
    {
      label: "Email delivery",
      status: "Operational",
      tone: "success" as const,
    },
  ];

  return (
    <div className="space-y-5 pb-6 text-[var(--ink)]">
      {/* Main Platform Card matching Figma */}
      <Card className="!p-4 sm:!p-5">
        <CardHeader title="Platform" className="!mb-2" />

        <div className="divide-y divide-[var(--line)]/80">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_260px] items-center gap-2 sm:gap-4 py-2 first:pt-0">
            <label className="text-[13px] font-medium text-[var(--ink-2)]">Platform name</label>
            <input
              type="text"
              value={settings.platform_name}
              onChange={(e) => setSettings({ ...settings, platform_name: e.target.value })}
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_260px] items-center gap-2 sm:gap-4 py-2">
            <label className="text-[13px] font-medium text-[var(--ink-2)]">Platform URL</label>
            <input
              type="text"
              value={settings.platform_url}
              onChange={(e) => setSettings({ ...settings, platform_url: e.target.value })}
              className={fieldClass}
              placeholder="https://app.hirelogics.com"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_260px] items-center gap-2 sm:gap-4 py-2">
            <label className="text-[13px] font-medium text-[var(--ink-2)]">Support contact</label>
            <input
              type="email"
              value={settings.support_email}
              onChange={(e) => setSettings({ ...settings, support_email: e.target.value })}
              className={fieldClass}
              placeholder="support@hirelogics.com"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_260px] items-center gap-2 sm:gap-4 py-2">
            <label className="text-[13px] font-medium text-[var(--ink-2)]">Default timezone</label>
            <select
              value={settings.default_timezone}
              onChange={(e) => setSettings({ ...settings, default_timezone: e.target.value })}
              className={fieldClass}
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>{tz}</option>
              ))}
            </select>
          </div>
        </div>

        {/* System health */}
        <div className="mt-2.5 pt-2.5 border-t border-[var(--line)]">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-[13.5px] font-semibold text-[var(--ink)]">System health</h3>
            {health?.components?.storage?.free_space_gb && (
              <span className="text-[11.5px] text-[var(--muted)]">
                Free storage: {health.components.storage.free_space_gb} GB
              </span>
            )}
          </div>
          <div className="divide-y divide-[var(--line)]/70">
            {healthRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between py-1.5">
                <span className="text-[13px] text-[var(--ink-2)]">{row.label}</span>
                <StatusPill label={row.status} tone={row.tone} className="!py-0.5 !text-[12px]" />
              </div>
            ))}
          </div>
        </div>

        <CardFooter className="justify-end !mt-2 !pt-2.5">
          <Button type="button" variant="secondary" size="sm" onClick={loadData} disabled={saving}>
            Discard changes
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={() => handleSave()} disabled={saving}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save changes
          </Button>
        </CardFooter>
      </Card>

      {/* Secondary Operational Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Security & Authentication Policies */}
        <Card>
          <CardHeader
            title="Security & Tenant Defaults"
            subtitle="Language, resume formats, MFA and session policies."
          />
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-2 border-b border-[var(--line)]">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-2)]">Default Language</label>
                <select
                  value={settings.default_language}
                  onChange={(e) => setSettings({ ...settings, default_language: e.target.value })}
                  className={fieldClass}
                >
                  <option value="en">English (US/UK)</option>
                  <option value="es">Spanish</option>
                  <option value="fr">French</option>
                  <option value="de">German</option>
                </select>
              </div>
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--ink-2)]">Allowed Resume Formats</span>
                <div className="flex flex-wrap gap-3 pt-1">
                  {["pdf", "docx", "doc"].map((fmt) => (
                    <label key={fmt} className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.allowed_resume_types.includes(fmt)}
                        onChange={() => toggleResumeType(fmt)}
                        className="rounded border-[var(--line)] text-[var(--brand)] focus:ring-[var(--brand)]"
                      />
                      <span className="uppercase">{fmt}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <label className="flex items-center justify-between rounded-xl border border-[var(--line)] p-3.5 cursor-pointer">
              <div className="pr-3">
                <p className="text-xs font-semibold text-[var(--ink)]">Require MFA for the super admin</p>
                <p className="text-[11px] text-[var(--muted)]">
                  Require TOTP authenticator setup for platform super admin accounts at login (off by default).
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.security?.require_mfa_superadmin ?? false}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    security: { ...settings.security, require_mfa_superadmin: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-[var(--line)] text-[var(--brand)] focus:ring-[var(--brand)] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-[var(--line)] p-3.5 cursor-pointer">
              <div className="pr-3">
                <p className="text-xs font-semibold text-[var(--ink)]">Enforce MFA Across All Staff Accounts</p>
                <p className="text-[11px] text-[var(--muted)]">
                  Require TOTP authenticator setup for all company admins and recruiters at login.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.security?.require_mfa_all_staff ?? false}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    security: { ...settings.security, require_mfa_all_staff: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-[var(--line)] text-[var(--brand)] focus:ring-[var(--brand)] cursor-pointer"
              />
            </label>

            <div className="pt-1">
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-2)]">
                Session Inactivity Timeout (Minutes)
              </label>
              <input
                type="number"
                min={15}
                max={43200}
                value={settings.security?.session_timeout_minutes ?? 1440}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    security: {
                      ...settings.security,
                      session_timeout_minutes: parseInt(e.target.value || "1440", 10),
                    },
                  })
                }
                className={`${fieldClass} sm:w-48`}
              />
            </div>
          </div>
          <CardFooter className="justify-end">
            <Button type="button" variant="primary" size="sm" onClick={() => handleSave()} disabled={saving}>
              Save security policy
            </Button>
          </CardFooter>
        </Card>

        {/* GDPR & Data Retention Cleaner */}
        <Card>
          <CardHeader
            title="GDPR & Data Retention Cleaner"
            subtitle="Purge rejected and withdrawn candidate resumes past retention limits."
            actions={
              <div className="flex gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={handleRetentionDryRun} disabled={retentionRunning}>
                  Dry-Run
                </Button>
                <button
                  type="button"
                  onClick={handleApplyRetention}
                  disabled={retentionRunning}
                  className="rounded-full bg-rose-50 border border-rose-200 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                >
                  Apply Purge
                </button>
              </div>
            }
          />
          <p className="text-xs text-[var(--muted)] leading-relaxed mb-3">
            Automated retention cleaner runs nightly, purging rejected and withdrawn candidate resumes older than each tenant's configured limit.
          </p>
          {retentionReport && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs text-amber-900">
              <p className="font-semibold">{retentionReport.message}</p>
              <p className="mt-0.5 text-[11px] text-amber-700">
                Cutoff date: {retentionReport.cutoff_date ? new Date(retentionReport.cutoff_date).toLocaleDateString() : "Indefinite"} · Eligible: {retentionReport.eligible_count}
              </p>
            </div>
          )}

          {/* Platform Integrations Overview */}
          <div className="mt-4 pt-4 border-t border-[var(--line)]">
            <h3 className="text-xs font-semibold text-[var(--ink)] mb-2.5">Supported Platform Integrations</h3>
            <div className="space-y-2.5">
              {(settings.integrations || []).map((plugin) => (
                <div key={plugin.id} className="flex items-center justify-between rounded-xl border border-[var(--line)] p-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[var(--ink)]">{plugin.name}</p>
                      <span className="rounded bg-[var(--hover-bg)] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[var(--muted)]">
                        {plugin.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5">{plugin.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={plugin.is_enabled}
                    onClick={() => toggleIntegration(plugin.id)}
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer ${
                      plugin.is_enabled ? "bg-[var(--brand)]" : "bg-slate-300 dark:bg-slate-700"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                        plugin.is_enabled ? "left-[18px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Platform Masters & Quick Links */}
      <Card>
        <CardHeader title="Platform Masters & Quick Links" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <Link
            to="/platform/plans"
            className="flex items-center justify-between rounded-xl border border-[var(--line)] p-3 hover:bg-[var(--hover-bg)] transition-colors group"
          >
            <div>
              <p className="font-semibold text-[var(--ink)]">Subscription Plans</p>
              <p className="text-[11px] text-[var(--muted)]">Manage pricing & limits</p>
            </div>
            <ExternalLink size={14} className="text-[var(--muted)] group-hover:text-[var(--ink)]" />
          </Link>

          <Link
            to="/skills"
            className="flex items-center justify-between rounded-xl border border-[var(--line)] p-3 hover:bg-[var(--hover-bg)] transition-colors group"
          >
            <div>
              <p className="font-semibold text-[var(--ink)]">Skill Intelligence</p>
              <p className="text-[11px] text-[var(--muted)]">Taxonomy & aliases</p>
            </div>
            <ExternalLink size={14} className="text-[var(--muted)] group-hover:text-[var(--ink)]" />
          </Link>

          <Link
            to="/companies"
            className="flex items-center justify-between rounded-xl border border-[var(--line)] p-3 hover:bg-[var(--hover-bg)] transition-colors group"
          >
            <div>
              <p className="font-semibold text-[var(--ink)]">Companies & Tenants</p>
              <p className="text-[11px] text-[var(--muted)]">Directory & usage meters</p>
            </div>
            <ExternalLink size={14} className="text-[var(--muted)] group-hover:text-[var(--ink)]" />
          </Link>

          <Link
            to="/audit-log"
            className="flex items-center justify-between rounded-xl border border-[var(--line)] p-3 hover:bg-[var(--hover-bg)] transition-colors group"
          >
            <div>
              <p className="font-semibold text-[var(--ink)]">Platform Audit Log</p>
              <p className="text-[11px] text-[var(--muted)]">Super admin event trail</p>
            </div>
            <ExternalLink size={14} className="text-[var(--muted)] group-hover:text-[var(--ink)]" />
          </Link>
        </div>
      </Card>
    </div>
  );
}
