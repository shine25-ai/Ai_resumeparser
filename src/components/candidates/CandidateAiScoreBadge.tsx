import { Sparkles } from "lucide-react";

interface CandidateAiScoreBadgeProps {
  score?: number | null;
}

const scoreTone = (score: number) =>
  score >= 75
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : score >= 50
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : "border-rose-200 bg-rose-50 text-rose-700";

/** Renders a candidate's AI score badge, or a muted dash when absent. */
export default function CandidateAiScoreBadge({ score }: CandidateAiScoreBadgeProps) {
  if (typeof score !== "number" || Number.isNaN(score)) {
    return <span className="text-xs text-slate-400">—</span>;
  }

  const rounded = Math.round(score);
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${scoreTone(
        rounded
      )}`}
      title={`AI Score: ${rounded}/100`}
    >
      <Sparkles size={11} className="shrink-0" />
      <span>{rounded}%</span>
    </span>
  );
}
