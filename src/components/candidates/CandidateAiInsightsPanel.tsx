import { AlertTriangle, BookOpen, CheckCircle2, Sparkles } from "lucide-react";
import type { CandidateAiInsights } from "../../utils/candidatesApi";

interface CandidateAiInsightsPanelProps {
  insights?: CandidateAiInsights | null;
}

const formatTraitLabel = (key: string) =>
  key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

/** Renders AI insights (personality scores, strengths, red flags, upskilling) with honest empty states. */
export default function CandidateAiInsightsPanel({ insights }: CandidateAiInsightsPanelProps) {
  const personalityEntries = Object.entries(insights?.personality || {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== ""
  );
  const strengths = Array.isArray(insights?.strengths) ? insights.strengths.filter(Boolean) : [];
  const redFlags = Array.isArray(insights?.red_flags) ? insights.red_flags.filter(Boolean) : [];
  const upskilling = Array.isArray(insights?.upskilling) ? insights.upskilling.filter(Boolean) : [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Sparkles size={18} className="text-indigo-600" />
          <span>AI Insights</span>
        </h3>
      </div>

      {/* Personality Breakdown */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Soft-Skill &amp; Personality Signals
        </h4>
        {personalityEntries.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {personalityEntries.map(([trait, rawScore]) => {
              const numScore = typeof rawScore === "number" ? rawScore : Number(rawScore);
              const isPct = !Number.isNaN(numScore) && numScore >= 0 && numScore <= 100;
              return (
                <div
                  key={trait}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{formatTraitLabel(trait)}</span>
                    <span className="font-bold text-indigo-700">
                      {isPct ? `${Math.round(numScore)}%` : String(rawScore)}
                    </span>
                  </div>
                  {isPct && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${Math.min(100, Math.max(0, numScore))}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400">No personality scores available yet.</p>
        )}
      </div>

      {/* Strengths, Red Flags, Upskilling */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Strengths */}
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
            <CheckCircle2 size={14} className="text-emerald-600" />
            <span>Strengths</span>
          </div>
          {strengths.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {strengths.map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs font-medium text-emerald-800"
                >
                  {item}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No strengths recorded.</p>
          )}
        </div>

        {/* Red Flags */}
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/30 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-800">
            <AlertTriangle size={14} className="text-rose-600" />
            <span>Red Flags</span>
          </div>
          {redFlags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {redFlags.map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-800"
                >
                  {item}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No red flags detected.</p>
          )}
        </div>

        {/* Recommended Upskilling */}
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/30 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
            <BookOpen size={14} className="text-amber-600" />
            <span>Recommended Upskilling</span>
          </div>
          {upskilling.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {upskilling.map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="rounded-md border border-amber-200 bg-white px-2.5 py-1 text-xs font-medium text-amber-900"
                >
                  {item}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No upskilling recommendations.</p>
          )}
        </div>
      </div>
    </div>
  );
}
