import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Edit2,
  Loader2,
  Mail,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  createUser,
  deleteUser,
  getRoles,
  getUsers,
  updateUser,
  type RoleItem,
  type UserProfile,
} from "../utils/Api";
import { inviteUser } from "../utils/adminApi";
import { fetchAllCompanies, type Company } from "../utils/jobsApi";
import { Avatar, Button, Card, StatusPill, type StatusTone } from "../components/ui";
import { useFeedback } from "../components/ui/Feedback";
import { isPlatformMode, roleLabel, type NavUser } from "../components/shell/navigation";
import { useDepartments } from "../components/InvitationsPanel";

type SortKey = "name" | "role" | "company" | "status" | "login";

function readStoredUser(): NavUser | null {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

function formatDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function roleTone(role: string): StatusTone {
  const r = (role || "").toLowerCase();
  if (r === "superadmin") return "dark";
  if (r === "admin" || r === "platform_support") return "info";
  if (r === "hr_admin" || r === "recruiter") return "neutral";
  return "info";
}

export default function Users() {
  const { toast, confirm } = useFeedback();
  const currentUser = useMemo(() => readStoredUser(), []);
  const platform = isPlatformMode(currentUser);
  const departments = useDepartments();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [companiesMap, setCompaniesMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortAsc, setSortAsc] = useState(true);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [createMode, setCreateMode] = useState<"invite" | "direct">("invite");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "admin",
    department: "",
    is_active: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedUsers, fetchedRoles, fetchedCompanies] = await Promise.all([
        getUsers().catch(() => [] as UserProfile[]),
        getRoles().catch(() => [] as RoleItem[]),
        platform ? fetchAllCompanies().catch(() => [] as Company[]) : Promise.resolve([] as Company[]),
      ]);
      setUsers(fetchedUsers);
      setRoles(fetchedRoles);
      if (fetchedCompanies.length > 0) {
        const map: Record<string, string> = {};
        for (const c of fetchedCompanies) map[c.id] = c.name;
        setCompaniesMap(map);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load users", "error");
    } finally {
      setLoading(false);
    }
  }, [platform, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const roleNameFor = useCallback(
    (slug: string) => {
      const found = roles.find((r) => r.slug === slug);
      return found ? found.name : roleLabel(slug);
    },
    [roles]
  );

  const companyNameFor = useCallback(
    (u: UserProfile) => {
      if (u.company_name) return u.company_name;
      if (!u.company_id || u.company_id === "default") return "Platform";
      return companiesMap[u.company_id] || u.company_id;
    },
    [companiesMap]
  );

  const uniqueRoles = useMemo(() => {
    const slugs = new Set<string>();
    for (const u of users) if (u.role) slugs.add(u.role);
    for (const r of roles) if (r.slug) slugs.add(r.slug);
    return Array.from(slugs);
  }, [users, roles]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (roleFilter !== "all" && (u.role || "").toLowerCase() !== roleFilter.toLowerCase()) return false;
      if (statusFilter === "active" && !u.is_active) return false;
      if (statusFilter === "inactive" && u.is_active) return false;
      if (!q) return true;
      const comp = companyNameFor(u).toLowerCase();
      return (
        (u.full_name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        comp.includes(q)
      );
    });

    const dir = sortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      let av = "";
      let bv = "";
      if (sortKey === "name") {
        av = (a.full_name || "").toLowerCase();
        bv = (b.full_name || "").toLowerCase();
      } else if (sortKey === "role") {
        av = roleNameFor(a.role).toLowerCase();
        bv = roleNameFor(b.role).toLowerCase();
      } else if (sortKey === "company") {
        av = companyNameFor(a).toLowerCase();
        bv = companyNameFor(b).toLowerCase();
      } else if (sortKey === "status") {
        av = a.is_active ? "active" : "inactive";
        bv = b.is_active ? "active" : "inactive";
      } else {
        av = a.updated_at || a.created_at || "";
        bv = b.updated_at || b.created_at || "";
      }
      return av.localeCompare(bv) * dir;
    });
  }, [users, roleFilter, statusFilter, search, sortKey, sortAsc, companyNameFor, roleNameFor]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
  };

  const openInviteModal = () => {
    setEditingUser(null);
    setCreateMode("invite");
    setForm({
      full_name: "",
      email: "",
      password: "",
      role: roles.find((r) => r.slug !== "superadmin")?.slug || "admin",
      department: "",
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setCreateMode("direct");
    setForm({
      full_name: u.full_name || "",
      email: u.email || "",
      password: "",
      role: u.role || "user",
      department: u.department || "",
      is_active: u.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingUser) {
        const payload: {
          full_name: string;
          role: string;
          is_active: boolean;
          department?: string;
          password?: string;
        } = {
          full_name: form.full_name.trim(),
          role: form.role,
          is_active: form.is_active,
          department: form.department || undefined,
        };
        if (form.password.trim()) payload.password = form.password.trim();
        await updateUser(editingUser.id, payload);
        toast("User updated successfully.", "success");
      } else if (createMode === "invite") {
        await inviteUser({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          role: form.role,
          department: form.department || "",
        });
        toast("Invitation sent successfully.", "success");
      } else {
        await createUser({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          is_active: form.is_active,
          department: form.department || undefined,
        });
        toast("User created successfully.", "success");
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save user", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: UserProfile) => {
    const ok = await confirm({
      title: "Delete User",
      message: `Remove ${u.full_name} (${u.email})? This action cannot be undone.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteUser(u.id);
      toast("User removed.", "success");
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete user", "error");
    }
  };

  const fieldClass =
    "w-full rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[13.5px] text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none";

  return (
    <div className="w-full pb-6">
      <Card>
        {/* Filter & Action Toolbar */}
        <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-[var(--line)]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email or company"
              className="w-full rounded-full border border-[var(--line)] bg-[var(--app-bg)]/50 pl-9 pr-4 py-2 text-[13.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:bg-[var(--surface)] focus:border-[var(--brand)] focus:outline-none transition-colors"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[13.5px] text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none cursor-pointer"
          >
            <option value="all">All roles</option>
            {uniqueRoles.map((slug) => (
              <option key={slug} value={slug}>
                {roleNameFor(slug)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[13.5px] text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none cursor-pointer"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          {(search || roleFilter !== "all" || statusFilter !== "all") && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Reset
            </button>
          )}

          <div className="ml-auto">
            <Button variant="primary" size="sm" onClick={openInviteModal}>
              <Plus size={15} />
              {platform ? "Invite admin" : "Invite user"}
            </Button>
          </div>
        </div>

        {/* Users Table */}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[var(--muted)] gap-2">
            <Loader2 size={18} className="animate-spin" />
            Loading users…
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-16 text-center text-sm text-[var(--muted)]">
            No users match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[12px] font-medium text-[var(--muted)]">
                  <th className="py-3 pr-4">
                    <button type="button" onClick={() => toggleSort("name")} className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer">
                      User <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button type="button" onClick={() => toggleSort("role")} className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer">
                      Role <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button type="button" onClick={() => toggleSort("company")} className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer">
                      Assigned company <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button type="button" onClick={() => toggleSort("status")} className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer">
                      Status <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button type="button" onClick={() => toggleSort("login")} className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer">
                      Last login <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]/70">
                {filteredUsers.map((u) => {
                  const isProtected = !!u.is_superadmin || (u.role || "").toLowerCase() === "superadmin";
                  return (
                    <tr key={u.id} className="hover:bg-[var(--hover-bg)]/50 transition-colors">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3 min-w-[210px]">
                          <Avatar name={u.full_name || u.email} size="sm" />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
                              {u.full_name || "Unnamed User"}
                            </p>
                            <p className="text-[12px] text-[var(--muted)] truncate">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusPill label={roleNameFor(u.role)} tone={roleTone(u.role)} dot={false} />
                      </td>
                      <td className="py-3 px-3 text-[13.5px] text-[var(--ink-2)] whitespace-nowrap">
                        {companyNameFor(u)}
                      </td>
                      <td className="py-3 px-3">
                        <StatusPill
                          label={u.is_active ? "Active" : "Inactive"}
                          tone={u.is_active ? "success" : "danger"}
                        />
                      </td>
                      <td className="py-3 px-3 text-[13px] text-[var(--muted)] whitespace-nowrap tabular-nums">
                        {formatDate(u.updated_at || u.created_at)}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {isProtected ? (
                          <span className="text-[12px] text-[var(--muted)]">Protected</span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              aria-label={`Edit ${u.full_name}`}
                              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover-bg)] cursor-pointer"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(u)}
                              aria-label={`Delete ${u.full_name}`}
                              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Invite / Create / Edit User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[22px] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--card-shadow)]">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--line)]">
              <div className="flex items-center gap-2">
                <UserPlus size={18} className="text-[var(--ink)]" />
                <h2 className="text-[17px] font-semibold text-[var(--ink)]">
                  {editingUser ? "Edit User" : platform ? "Invite Admin" : "Invite User"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover-bg)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {!editingUser && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--hover-bg)] mb-4">
                <button
                  type="button"
                  onClick={() => setCreateMode("invite")}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    createMode === "invite"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                      : "text-[var(--muted)]"
                  }`}
                >
                  <Mail size={12} className="inline mr-1" />
                  Email Invite
                </button>
                <button
                  type="button"
                  onClick={() => setCreateMode("direct")}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    createMode === "direct"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                      : "text-[var(--muted)]"
                  }`}
                >
                  <Plus size={12} className="inline mr-1" />
                  Set Password
                </button>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className={fieldClass}
                  placeholder="Jane Doe"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  disabled={!!editingUser}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={`${fieldClass} disabled:opacity-60`}
                  placeholder="jane@company.com"
                />
              </div>

              {(editingUser || createMode === "direct") && (
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                    {editingUser ? "New Password (optional)" : "Password"}
                  </label>
                  <input
                    type="password"
                    required={!editingUser && createMode === "direct"}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className={fieldClass}
                    placeholder={editingUser ? "Leave blank to keep current" : "Minimum 6 characters"}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className={fieldClass}
                  >
                    {roles
                      .filter((r) => r.slug !== "superadmin")
                      .map((r) => (
                        <option key={r.slug} value={r.slug}>
                          {r.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Department</label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className={fieldClass}
                  >
                    <option value="">None</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editingUser && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[var(--ink-2)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="rounded border-[var(--line)]"
                  />
                  Account is active
                </label>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
                <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? <Loader2 size={14} className="animate-spin" /> : null}
                  {editingUser ? "Save changes" : createMode === "invite" ? "Send invite" : "Create user"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
