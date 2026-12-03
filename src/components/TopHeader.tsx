import { useState, useEffect, useMemo, useRef, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  HelpCircle,
  Search,
  ChevronDown,
  Moon,
  Sun,
  Settings,
  LogOut,
  CheckCheck,
  User,
  KeyRound,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  apiFetch,
  BASE_URL,
  getDashboardNotifications,
  fetchInAppNotifications,
  markInAppNotificationRead,
  markAllInAppNotificationsRead,
} from '../utils/Api';
import type { DashboardNotification } from '../types/dashboard';
import { clearBrandingCache, useTheme } from '../theme/ThemeProvider';
import { loginPath } from '../theme/brandingCache';
import CommandPalette from './shell/CommandPalette';
import { Avatar } from './ui/Avatar';
import { allowed, getStoredUser, isPlatformMode, pageMetaFor, roleLabel, usesShellTitle } from './shell/navigation';
import Breadcrumb from './shell/Breadcrumb';

const STORAGE_READ_NOTIFS_KEY = 'dashboard_read_notifs_v1';

function getSeverityDot(severity: DashboardNotification['severity']) {
  if (severity === 'danger') return 'bg-rose-500';
  if (severity === 'warning') return 'bg-amber-500';
  if (severity === 'success') return 'bg-emerald-500';
  return 'bg-indigo-500';
}

export function TopHeader() {
  const location = useLocation();
  const navigate = useNavigate();

  const [userName, setUserName] = useState<string>('');
  const [userRole, setUserRole] = useState<string>('');
  const [userEmail, setUserEmail] = useState<string>('');

  // Dark mode follows the company's setting (off / user's choice / system): see ThemeProvider.
  const { isDark: darkMode, canToggleDark, toggleDark, branding } = useTheme();

  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_READ_NOTIFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return new Set(parsed.map(String));
      }
    } catch {
      // ignore
    }
    return new Set();
  });

  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  // Ctrl+K / ⌘K opens the search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountModal, setAccountModal] = useState<'profile' | 'password' | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const storedUser = getStoredUser();
  const pageMeta = useMemo(
    () => pageMetaFor(location.pathname, location.search, getStoredUser()),
    [location.pathname, location.search]
  );

  const openAccountModal = (kind: 'profile' | 'password') => {
    setProfileOpen(false);
    setAccountModal(kind);
  };


  useEffect(() => {
    try {
      const raw = localStorage.getItem('user');
      if (raw) {
        const u = JSON.parse(raw);
        if (u.full_name) setUserName(u.full_name);
        if (u.email) setUserEmail(u.email);
        setUserRole(isPlatformMode(u) ? 'Super Admin' : roleLabel(u.role));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchInAppNotifications()
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res?.notifications) && res.notifications.length > 0) {
          const mapped: (DashboardNotification & { inAppId?: string; isRead?: boolean })[] = res.notifications.map((n) => ({
            id: n.id,
            inAppId: n.id,
            title: n.title,
            description: n.message,
            time: n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently',
            type: n.type || 'info',
            severity: (n.type === 'limit_warning' || n.type === 'warning' ? 'warning' : n.type === 'error' ? 'danger' : 'info') as any,
            actionPath: n.link || '',
            isRead: n.is_read,
          }));
          setNotifications(mapped);
          const read = new Set<string>();
          mapped.forEach((m) => {
            if (m.isRead) read.add(m.id);
          });
          setReadIds(read);
          return;
        }
        // Fallback to dashboard notifications
        getDashboardNotifications(7)
          .then((dRes) => {
            if (active && Array.isArray(dRes?.notifications)) {
              setNotifications(dRes.notifications);
            }
          })
          .catch(() => undefined);
      })
      .catch(() => {
        getDashboardNotifications(7)
          .then((dRes) => {
            if (active && Array.isArray(dRes?.notifications)) {
              setNotifications(dRes.notifications);
            }
          })
          .catch(() => undefined);
      });
    return () => {
      active = false;
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!notifOpen && !profileOpen && !shortcutsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setShortcutsOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClick);
    };
  }, [notifOpen, profileOpen, shortcutsOpen]);

  const unreadCount = notifications.filter((n) => !readIds.has(n.id)).length;

  const markRead = (id: string) => {
    markInAppNotificationRead(id).catch(() => undefined);
    setReadIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem(STORAGE_READ_NOTIFS_KEY, JSON.stringify(Array.from(next).slice(-100)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const markAllRead = () => {
    markAllInAppNotificationsRead().catch(() => undefined);
    setReadIds((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.id));
      try {
        localStorage.setItem(STORAGE_READ_NOTIFS_KEY, JSON.stringify(Array.from(next).slice(-100)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    clearBrandingCache();
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    navigate(loginPath());
  };

  const platformMode = isPlatformMode(storedUser);

  return (
    <header className="mb-4 md:mb-5 flex flex-wrap items-center justify-between gap-3 md:gap-4">
      {/* Left: Route Page Title & Subtitle */}
      {usesShellTitle(location.pathname, storedUser) ? (
        <div className="min-w-0">
          <h1 className="text-[26px] sm:text-[34px] leading-[1.24] font-semibold tracking-[-0.025em] text-[var(--ink)]">
            {pageMeta.title}
          </h1>
          <p className="mt-0.5 text-[14px] sm:text-[16px] text-[var(--muted)] leading-snug">
            {pageMeta.subtitle}
          </p>
        </div>
      ) : (
        <div className="min-w-0">
          <Breadcrumb />
        </div>
      )}

      {/* Right: Search pill, Notification bell, Profile pill */}
      <div className="flex items-center gap-2.5 flex-wrap justify-end ml-auto">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label={platformMode ? 'Search companies, pages' : 'Search jobs, candidates'}
          className="flex h-[46px] sm:h-[50px] w-full sm:w-[260px] lg:w-[290px] items-center gap-2.5 rounded-full bg-[var(--surface)] border border-[var(--line)]/70 px-[18px] text-left text-[15px] text-[var(--muted)] shadow-[var(--card-shadow)] transition-colors hover:bg-[var(--hover-bg)] cursor-pointer"
        >
          <Search size={17} className="shrink-0" />
          <span className="flex-1 truncate">
            {platformMode ? 'Search companies…' : 'Search jobs, candidates…'}
          </span>
          <kbd className="hidden rounded-md border border-[var(--line)] bg-[var(--hover-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--muted)] sm:inline">
            {isMac ? '⌘K' : 'Ctrl+K'}
          </kbd>
        </button>
        <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />

        {/* Notifications Bell with Unread Badge */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            aria-expanded={notifOpen}
            className="relative w-[46px] h-[46px] sm:w-[50px] sm:h-[50px] flex items-center justify-center rounded-full bg-[var(--surface)] border border-[var(--line)]/70 text-[var(--ink)] shadow-[var(--card-shadow)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
          >
            <Bell size={19} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[22px] h-[22px] px-1 rounded-full bg-[#8A5F77] text-white text-[12px] font-bold leading-none flex items-center justify-center tabular-nums shadow-xs">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="dialog"
              aria-label="Notifications"
              className="absolute right-0 mt-2 w-80 sm:w-96 bg-[var(--surface)] rounded-[18px] border border-[var(--line)] shadow-[var(--card-shadow)] overflow-hidden z-50"
            >
              <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-[13.5px] font-semibold text-[var(--ink)]">Notifications</h3>
                  {unreadCount > 0 && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pk)] text-[#764C64] tabular-nums">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="text-[12px] font-semibold text-[var(--bl)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck size={13} />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[var(--line)]">
                {notifications.length > 0 ? (
                  notifications.map((n) => {
                    const isRead = readIds.has(n.id);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markRead(n.id);
                          setNotifOpen(false);
                          if (n.actionPath) navigate(n.actionPath);
                        }}
                        className={`w-full px-4 py-3 text-left hover:bg-[var(--hover-bg)] transition-colors flex items-start gap-2.5 cursor-pointer ${
                          isRead ? 'opacity-65' : 'bg-[var(--pe)]/20'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${getSeverityDot(n.severity)}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[var(--ink)] leading-snug">
                              {n.title}
                            </span>
                            <span className="text-[11px] text-[var(--muted)] shrink-0 tabular-nums">
                              {n.time}
                            </span>
                          </div>
                          <p className="text-[12px] text-[var(--muted)] mt-0.5 leading-snug">
                            {n.description}
                          </p>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-xs text-[var(--muted)]">
                    You&apos;re all caught up — no notifications.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar + Profile Pill Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2.5 h-[48px] sm:h-[54px] pl-[7px] pr-[14px] rounded-full bg-[var(--surface)] border border-[var(--line)]/70 shadow-[var(--card-shadow)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
            title={`${userName || 'User'} (${userRole})`}
          >
            <Avatar name={userName || 'User'} variant="gradient" size="md" />
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-[15px] font-semibold text-[var(--ink)] max-w-[160px] truncate leading-[1.2]">
                {userName || 'User'}
              </div>
              <div className="text-[13px] text-[var(--muted)] leading-[1.2]">{userRole}</div>
            </div>
            <ChevronDown size={15} className="text-[var(--muted)] shrink-0" />
          </button>

          {profileOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-60 bg-[var(--surface)] rounded-[18px] border border-[var(--line)] shadow-[var(--card-shadow)] p-1.5 z-50"
            >
              <div className="px-3 py-2 border-b border-[var(--line)] mb-1">
                <div className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
                  {userName || 'User'}
                </div>
                {userEmail && (
                  <div className="text-[12px] text-[var(--muted)] truncate">{userEmail}</div>
                )}
                <div className="text-[11px] font-semibold text-[var(--bl)] uppercase tracking-wider mt-0.5">
                  {userRole}
                </div>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => openAccountModal('profile')}
                className="w-full px-3 py-2 rounded-[12px] text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--hover-bg)] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <User size={15} className="text-[var(--muted)]" />
                <span>My profile</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => openAccountModal('password')}
                className="w-full px-3 py-2 rounded-[12px] text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--hover-bg)] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <KeyRound size={15} className="text-[var(--muted)]" />
                <span>Change password</span>
              </button>

              {canToggleDark && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={toggleDark}
                  className="w-full px-3 py-2 rounded-[12px] text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--hover-bg)] flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  {darkMode ? (
                    <Sun size={15} className="text-amber-500" />
                  ) : (
                    <Moon size={15} className="text-[var(--muted)]" />
                  )}
                  <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  setShortcutsOpen(true);
                }}
                className="w-full px-3 py-2 rounded-[12px] text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--hover-bg)] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <HelpCircle size={15} className="text-[var(--muted)]" />
                <span>Keyboard shortcuts</span>
              </button>

              {allowed(getStoredUser(), 'settings') && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full px-3 py-2 rounded-[12px] text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--hover-bg)] flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Settings size={15} className="text-[var(--muted)]" />
                  <span>Settings</span>
                </button>
              )}

              <hr className="my-1 border-0 border-t border-[var(--line)]" />

              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="w-full px-3 py-2 rounded-[12px] text-left text-[13.5px] font-medium text-[#8A4B5E] dark:text-rose-400 hover:bg-[var(--hover-bg)] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <LogOut size={15} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
            className="w-full max-w-sm rounded-[20px] border border-[var(--line)] bg-[var(--surface)] shadow-[var(--card-shadow)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[var(--bl)]" />
                <h3 id="shortcuts-title" className="text-sm font-bold text-[var(--ink)]">
                  Keyboard shortcuts
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="rounded-lg p-1 text-[var(--muted)] hover:bg-[var(--hover-bg)] hover:text-[var(--ink)] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-[13.5px] text-[var(--ink)]">
              <div className="flex items-center justify-between py-1">
                <span>Search anything</span>
                <kbd className="rounded-md border border-[var(--line)] bg-[var(--hover-bg)] px-2 py-0.5 text-xs font-medium">
                  {isMac ? '⌘ K' : 'Ctrl + K'}
                </kbd>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Close a pop-up</span>
                <kbd className="rounded-md border border-[var(--line)] bg-[var(--hover-bg)] px-2 py-0.5 text-xs font-medium">
                  Esc
                </kbd>
              </div>
              <p className="mt-2 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
                Need help? Ask your company administrator
                {branding.app_name ? ` or the ${branding.app_name} team` : ''}.
              </p>
            </div>
          </div>
        </div>
      )}

      {accountModal === 'profile' && (
        <ProfileModal
          fallbackName={userName}
          fallbackEmail={userEmail}
          fallbackRole={userRole}
          onClose={() => setAccountModal(null)}
          onSaved={(updatedName) => setUserName(updatedName)}
        />
      )}
      {accountModal === 'password' && (
        <ChangePasswordModal onClose={() => setAccountModal(null)} />
      )}
    </header>
  );
}

function ProfileModal({
  fallbackName,
  fallbackEmail,
  fallbackRole,
  onClose,
  onSaved,
}: {
  fallbackName: string;
  fallbackEmail: string;
  fallbackRole: string;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [fullName, setFullName] = useState(fallbackName);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(fallbackEmail);
  const [role, setRole] = useState(fallbackRole);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${BASE_URL}/users/me`)
      .then((res) => res.json().then((body) => ({ ok: res.ok, body })))
      .then(({ ok, body }) => {
        if (cancelled || !ok) return;
        const me = (body?.data || body) as {
          full_name?: string;
          phone?: string | null;
          email?: string;
          role?: string;
        };
        if (me.full_name) setFullName(me.full_name);
        if (me.phone !== undefined) setPhone(me.phone || '');
        if (me.email) setEmail(me.email);
        if (me.role) setRole(roleLabel(me.role));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiFetch(`${BASE_URL}/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: trimmedName,
          phone: phone.trim() || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.detail || body?.message || 'Could not update profile.');
      }
      const updated = (body?.data || body) as { full_name?: string; phone?: string | null };
      const nextName = updated.full_name || trimmedName;
      try {
        const stored = JSON.parse(localStorage.getItem('user') || '{}');
        localStorage.setItem(
          'user',
          JSON.stringify({ ...stored, full_name: nextName, phone: updated.phone ?? (phone.trim() || null) }),
        );
      } catch {
        // ignore storage failure
      }
      onSaved(nextName);
      setSuccess('Profile updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">My profile</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              disabled={loading || saving}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                readOnly
                value={email}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <input
                type="text"
                readOnly
                value={role}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              maxLength={30}
              disabled={loading || saving}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555 0100"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!oldPassword) {
      setError('Enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch(`${BASE_URL}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.detail || body?.message || 'Could not change password.');
      }
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password changed successfully.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">Change password</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Current password</label>
            <input
              type="password"
              required
              disabled={saving}
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New password</label>
            <input
              type="password"
              required
              minLength={6}
              disabled={saving}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm new password</label>
            <input
              type="password"
              required
              minLength={6}
              disabled={saving}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Update password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
