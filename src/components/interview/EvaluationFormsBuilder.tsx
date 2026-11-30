import { useMemo, useState } from "react";
import { Edit2, Loader2, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import type { JobOpening } from "../../utils/jobsApi";
import {
  DEFAULT_CRITERIA,
  createEvaluationForm,
  deleteEvaluationForm,
  updateEvaluationForm,
  type EvaluationCriterion,
  type EvaluationForm,
} from "../../utils/phase8Api";
import { useFeedback } from "../ui/Feedback";
import { Badge, btnPrimary, btnSecondary, inputClass, selectClass } from "./interviewUi";

interface CriterionDraft {
  id: string;
  label: string;
  description: string;
  weight: number;
}

const slugifyCriterionId = (label: string, index: number, used: Set<string>): string => {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 32) || `criterion_${index + 1}`;
  let candidate = base;
  let n = 2;
  while (used.has(candidate)) {
    candidate = `${base.slice(0, 28)}_${n++}`;
  }
  used.add(candidate);
  return candidate;
};

const emptyCriterion = (): CriterionDraft => ({
  id: "",
  label: "",
  description: "",
  weight: 0,
});

export default function EvaluationFormsBuilder({
  forms,
  jobs,
  onSaved,
}: {
  forms: EvaluationForm[];
  jobs: JobOpening[];
  onSaved: () => Promise<void>;
}) {
  const { toast, confirm } = useFeedback();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [jobId, setJobId] = useState<string>("");
  const [roundNumber, setRoundNumber] = useState<string>("");
  const [scaleMax, setScaleMax] = useState<number>(5);
  const [criteria, setCriteria] = useState<CriterionDraft[]>([]);
  const [saving, setSaving] = useState(false);

  const jobTitles = useMemo(
    () => Object.fromEntries(jobs.map((j) => [j.id, j.title])),
    [jobs],
  );

  const selectedJob = jobs.find((j) => j.id === jobId) || null;
  const availableRounds = selectedJob?.rounds?.length
    ? selectedJob.rounds.map((r, idx) => ({ num: r.order || idx + 1, name: r.name }))
    : [1, 2, 3, 4, 5].map((n) => ({ num: n, name: `Round ${n}` }));

  const totalWeight = useMemo(
    () => Math.round(criteria.reduce((sum, c) => sum + (Number(c.weight) || 0), 0) * 100) / 100,
    [criteria],
  );
  const weightsValid = totalWeight === 100;

  const startNew = () => {
    setEditingId(null);
    setCreating(true);
    setName("");
    setJobId("");
    setRoundNumber("");
    setScaleMax(5);
    setCriteria(
      DEFAULT_CRITERIA.map((c) => ({
        id: c.id,
        label: c.label,
        description: c.description || "",
        weight: c.weight,
      })),
    );
  };

  const startEdit = (form: EvaluationForm) => {
    setCreating(false);
    setEditingId(form.id);
    setName(form.name);
    setJobId(form.job_id || "");
    setRoundNumber(form.round_number != null ? String(form.round_number) : "");
    setScaleMax(form.scale_max || 5);
    setCriteria(
      form.criteria.map((c) => ({
        id: c.id,
        label: c.label,
        description: c.description || "",
        weight: c.weight,
      })),
    );
  };

  const cancelEditor = () => {
    setCreating(false);
    setEditingId(null);
  };

  const updateRow = (idx: number, patch: Partial<CriterionDraft>) => {
    setCriteria((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeRow = (idx: number) => {
    setCriteria((prev) => prev.filter((_, i) => i !== idx));
  };

  const loadDefaults = () => {
    setCriteria(
      DEFAULT_CRITERIA.map((c) => ({
        id: c.id,
        label: c.label,
        description: c.description || "",
        weight: c.weight,
      })),
    );
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast("Form name is required.", "error");
      return;
    }
    if (criteria.length === 0) {
      toast("Add at least one competency.", "error");
      return;
    }
    if (criteria.some((c) => !c.label.trim())) {
      toast("Every competency needs a name.", "error");
      return;
    }
    if (!weightsValid) {
      toast(`Weights must total 100% (currently ${totalWeight}%).`, "error");
      return;
    }

    const usedIds = new Set<string>();
    const payloadCriteria: EvaluationCriterion[] = criteria.map((c, idx) => {
      const existingId = c.id.trim();
      const id =
        existingId && !usedIds.has(existingId)
          ? (usedIds.add(existingId), existingId)
          : slugifyCriterionId(c.label.trim(), idx, usedIds);
      return {
        id,
        label: c.label.trim(),
        description: c.description.trim(),
        weight: Number(c.weight) || 0,
      };
    });

    const payload = {
      name: name.trim(),
      job_id: jobId || null,
      round_number: jobId && roundNumber ? Number(roundNumber) : null,
      scale_max: scaleMax,
      criteria: payloadCriteria,
    };

    setSaving(true);
    try {
      if (editingId) {
        await updateEvaluationForm(editingId, payload);
        toast("Evaluation form updated.", "success");
      } else {
        await createEvaluationForm(payload);
        toast("Evaluation form created.", "success");
      }
      cancelEditor();
      await onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save evaluation form.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (form: EvaluationForm) => {
    const ok = await confirm({
      title: "Delete evaluation form?",
      message: `Delete "${form.name}"? Existing submitted evaluations will keep their recorded scores.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteEvaluationForm(form.id);
      toast("Evaluation form deleted.", "info");
      if (editingId === form.id) cancelEditor();
      await onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete form.", "error");
    }
  };

  const isEditorOpen = creating || editingId !== null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Evaluation Forms</h2>
          <p className="text-xs text-slate-500">
            Configure competency rubrics per job and interview round, or set a company default.
          </p>
        </div>
        {!isEditorOpen && (
          <button type="button" onClick={startNew} className={btnPrimary}>
            <Plus className="h-3.5 w-3.5" /> New Evaluation Form
          </button>
        )}
      </div>

      {isEditorOpen && (
        <div className="rounded-xl border border-indigo-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              {editingId ? "Edit Evaluation Form" : "Create Evaluation Form"}
            </h3>
            <button type="button" onClick={cancelEditor} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
              Cancel
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Form Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Backend Round 1"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Job Opening</label>
              <select
                value={jobId}
                onChange={(e) => {
                  setJobId(e.target.value);
                  if (!e.target.value) setRoundNumber("");
                }}
                className={`w-full ${selectClass}`}
              >
                <option value="">Company default (all jobs)</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Interview Round</label>
              <select
                value={roundNumber}
                disabled={!jobId}
                onChange={(e) => setRoundNumber(e.target.value)}
                className={`w-full ${selectClass} disabled:opacity-50`}
              >
                <option value="">All rounds for this job</option>
                {availableRounds.map((r) => (
                  <option key={r.num} value={String(r.num)}>
                    Round {r.num} ({r.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Rating Scale</label>
              <select
                value={scaleMax}
                onChange={(e) => setScaleMax(Number(e.target.value))}
                className={`w-full ${selectClass}`}
              >
                <option value={5}>1 to 5 Stars</option>
                <option value={10}>1 to 10</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">Competencies</span>
                <Badge tone={weightsValid ? "emerald" : "rose"}>
                  Total weight: {totalWeight}% {weightsValid ? "(Valid)" : "(Must equal 100%)"}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={loadDefaults} className={btnSecondary}>
                  <Sparkles className="h-3.5 w-3.5" /> Load Defaults
                </button>
                <button
                  type="button"
                  onClick={() => setCriteria((prev) => [...prev, emptyCriterion()])}
                  className={btnSecondary}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Competency
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Competency Name *</th>
                    <th className="px-3 py-2.5">Description</th>
                    <th className="w-28 px-3 py-2.5 text-right">Weight (%)</th>
                    <th className="w-12 px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {criteria.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) => updateRow(idx, { label: e.target.value })}
                          placeholder="e.g. System Design"
                          className={inputClass}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) => updateRow(idx, { description: e.target.value })}
                          placeholder="What interviewers should look for"
                          className={inputClass}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={row.weight}
                          onChange={(e) => updateRow(idx, { weight: Number(e.target.value) })}
                          className={`${inputClass} text-right`}
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          aria-label="Remove competency"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {criteria.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                        No competencies yet. Click &ldquo;Add Competency&rdquo; or &ldquo;Load Defaults&rdquo;.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button type="button" onClick={cancelEditor} className={btnSecondary}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !weightsValid || !name.trim() || criteria.length === 0}
              className={btnPrimary}
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Form
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {forms.map((f) => {
          const scopeLabel = !f.job_id
            ? "Company Default"
            : f.round_number != null
              ? `${jobTitles[f.job_id] || "Job"} · Round ${f.round_number}`
              : `${jobTitles[f.job_id] || "Job"} · All Rounds`;
          const sumW = Math.round(f.criteria.reduce((s, c) => s + (c.weight || 0), 0) * 100) / 100;
          return (
            <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{f.name}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={f.job_id ? "sky" : "emerald"}>{scopeLabel}</Badge>
                    <Badge tone="slate">Scale 1–{f.scale_max}</Badge>
                    <Badge tone={sumW === 100 ? "emerald" : "amber"}>{sumW}% total</Badge>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(f)}
                    className={btnSecondary}
                    title="Edit form"
                  >
                    <Edit2 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(f)}
                    className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete form"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <ul className="divide-y divide-slate-100 text-xs">
                {f.criteria.map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-3 py-1.5">
                    <div>
                      <span className="font-semibold text-slate-800">{c.label}</span>
                      {c.description && <p className="text-[11px] text-slate-500">{c.description}</p>}
                    </div>
                    <span className="shrink-0 font-bold text-slate-700">{c.weight}%</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {forms.length === 0 && !isEditorOpen && (
          <div className="md:col-span-2 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
            No evaluation forms created yet. Create a company default form or per-job/round forms above.
          </div>
        )}
      </div>
    </div>
  );
}
