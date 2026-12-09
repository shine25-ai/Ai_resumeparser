import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowUpDown, Check, Eye, EyeOff, Globe, Loader2, Pencil, Plus, Power, Search, X } from "lucide-react";
import { useFeedback } from "./ui/Feedback";
import { Button, Card, StatusPill } from "./ui";
import { isPlatformMode, type NavUser } from "./shell/navigation";
import {
  createMaster,
  fetchMasterTypes,
  fetchMasters,
  updateMaster,
  type MasterEntry,
  type MasterType,
} from "../utils/adminApi";

/**
 * Master data (SRS 4.20): skills, skill groups, industries, job categories, locations,
 * education and experience levels, departments.
 */

function readUser(): NavUser | null {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

export default function MasterDataManager() {
  const { toast } = useFeedback();
  const user = useMemo(() => readUser(), []);
  const superAdmin = !!user?.is_superadmin || String(user?.role || "").toLowerCase() === "superadmin";
  const platformDefault = isPlatformMode(user);

  const [types, setTypes] = useState<MasterType[]>([]);
  const [type, setType] = useState("skill");
  const [scope, setScope] = useState<"company" | "platform">(platformDefault ? "platform" : "company");
  const [items, setItems] = useState<MasterEntry[]>([]);
  const [showOff, setShowOff] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [sortAsc, setSortAsc] = useState(true);

  // Add modal / inline form
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  const current = types.find((t) => t.id === type);
  const platformLocked = scope === "platform" && !!current?.company_only;

  useEffect(() => {
    fetchMasterTypes()
      .then((list) => {
        setTypes(list);
        if (list.length > 0 && !list.some((t) => t.id === type)) {
          setType(list[0].id);
        }
      })
      .catch((e) => toast(e instanceof Error ? e.message : "Could not load master data.", "error"));
  }, [toast, type]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await fetchMasters(type, scope, true));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not load entries.", "error");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [type, scope, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await createMaster(type, newName.trim(), scope);
      setNewName("");
      setAddOpen(false);
      toast(`Added to ${current?.label || "list"}.`, "success");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not add.", "error");
    } finally {
      setAdding(false);
    }
  };

  const rename = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || !editing.name.trim()) return;
    try {
      await updateMaster(editing.id, { name: editing.name.trim() }, scope);
      setEditing(null);
      toast("Entry updated.", "success");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not rename.", "error");
    }
  };

  const toggle = async (item: MasterEntry) => {
    try {
      await updateMaster(item.id, { is_active: !item.is_active }, scope);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update.", "error");
    }
  };

  // A company can change only its own entries; the platform list is the super admin's (in platform view).
  const canEdit = (item: MasterEntry) => (scope === "platform" ? item.is_global : !item.is_global);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = items
      .filter((i) => showOff || i.is_active)
      .filter((i) => !q || i.name.toLowerCase().includes(q) || (i.parent || "").toLowerCase().includes(q));
    return [...list].sort((a, b) => a.name.localeCompare(b.name) * (sortAsc ? 1 : -1));
  }, [items, showOff, filter, sortAsc]);

  const inputClass =
    "rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[13.5px] text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none";

  return (
    <div className="space-y-4 pb-6">
      {/* Top Scope Selector (for Super Admin) + Horizontal Pill Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {superAdmin && (
          <div className="flex items-center gap-2 text-[13px]">
            <span className="font-medium text-[var(--muted)]">Scope</span>
            <select
              aria-label="Master data scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as "company" | "platform")}
              className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none cursor-pointer"
            >
              <option value="platform">Platform list (All Companies)</option>
              <option value="company">This company</option>
            </select>
            {(filter || showOff) && (
              <button
                type="button"
                onClick={() => {
                  setFilter("");
                  setShowOff(false);
                }}
                className="px-2 py-1 text-[12.5px] font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* Category Pill Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {types.map((t) => {
          const active = type === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setType(t.id);
                setEditing(null);
                setAddOpen(false);
              }}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--dark-pill)] text-white shadow-xs"
                  : "bg-[var(--surface)] text-[var(--ink-2)] border border-[var(--line)] hover:bg-[var(--hover-bg)] hover:text-[var(--ink)]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Main Table Card */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--line)]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Search ${(current?.label || "items").toLowerCase()}…`}
              className="w-full rounded-full border border-[var(--line)] bg-[var(--app-bg)]/50 pl-9 pr-4 py-1.5 text-[13.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:bg-[var(--surface)] focus:border-[var(--brand)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOff((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--hover-bg)] cursor-pointer"
            >
              {showOff ? <EyeOff size={13} /> : <Eye size={13} />}
              {showOff ? "Hide turned off" : "Show turned off"}
            </button>
            {!platformLocked && (
              <Button variant="primary" size="sm" onClick={() => setAddOpen((v) => !v)}>
                <Plus size={14} /> Add
              </Button>
            )}
          </div>
        </div>

        {/* Inline Add Form when + Add clicked */}
        {addOpen && !platformLocked && (
          <form onSubmit={add} className="flex flex-wrap items-center gap-2 py-3 border-b border-[var(--line)] bg-[var(--app-bg)]/40 -mx-5 sm:-mx-6 px-5 sm:px-6">
            <input
              autoFocus
              value={newName}
              maxLength={120}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={`Enter new ${current?.label.toLowerCase() || "entry"} name…`}
              className={`${inputClass} flex-1 min-w-[200px]`}
            />
            <Button type="submit" variant="primary" size="sm" disabled={!newName.trim() || adding}>
              {adding ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Save
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => { setAddOpen(false); setNewName(""); }}>
              Cancel
            </Button>
          </form>
        )}

        {platformLocked ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">
            Departments belong to each company. Switch scope to <strong>This company</strong> to manage them.
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--muted)]">
            <Loader2 size={16} className="animate-spin" /> Loading…
          </div>
        ) : shown.length === 0 ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">
            No entries found.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[12px] font-medium text-[var(--muted)]">
                  <th className="py-3 pr-4">
                    <button
                      type="button"
                      onClick={() => setSortAsc((v) => !v)}
                      className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer"
                    >
                      Name <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="py-3 px-3">Group / Source</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]/70">
                {shown.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--hover-bg)]/50 transition-colors">
                    <td className="py-2.5 pr-4">
                      {editing?.id === item.id ? (
                        <form onSubmit={rename} className="flex items-center gap-2 max-w-md">
                          <input
                            autoFocus
                            value={editing.name}
                            maxLength={120}
                            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                            className={`${inputClass} flex-1 py-1`}
                          />
                          <button type="submit" className="rounded-lg bg-[var(--brand)] p-1.5 text-white cursor-pointer" aria-label="Save">
                            <Check size={14} />
                          </button>
                          <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--muted)] cursor-pointer" aria-label="Cancel">
                            <X size={14} />
                          </button>
                        </form>
                      ) : (
                        <span className={`text-[13.5px] font-medium ${item.is_active ? "text-[var(--ink)]" : "text-[var(--muted)] line-through"}`}>
                          {item.name}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[13px] text-[var(--muted)]">
                      {item.parent ? (
                        item.parent
                      ) : item.is_global ? (
                        <span className="inline-flex items-center gap-1">
                          <Globe size={12} /> Platform
                        </span>
                      ) : (
                        "Company"
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusPill
                        label={item.is_active ? "Active" : "Inactive"}
                        tone={item.is_active ? "success" : "danger"}
                      />
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      {canEdit(item) ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditing({ id: item.id, name: item.name })}
                            title="Rename"
                            aria-label={`Rename ${item.name}`}
                            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover-bg)] cursor-pointer"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggle(item)}
                            title={item.is_active ? "Turn off" : "Turn on"}
                            aria-label={item.is_active ? `Deactivate ${item.name}` : `Activate ${item.name}`}
                            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover-bg)] cursor-pointer"
                          >
                            <Power size={13} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[12px] text-[var(--muted)]">Global</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
