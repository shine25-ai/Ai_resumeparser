import { Calendar } from "lucide-react";
import type { CandidateInterviewStatus } from "../../utils/candidatesApi";

interface CandidateInterviewStatusCellProps {
  interviewStatus?: CandidateInterviewStatus | null;
}

const formatScheduledDate = (iso?: string | null): string | null => {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso.slice(0, 10);
  }
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

/** Renders interview assignment badge with scheduled date and job title, or "Not assigned". */
export default function CandidateInterviewStatusCell({
  interviewStatus,
}: CandidateInterviewStatusCellProps) {
  if (!interviewStatus?.assigned) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        Not assigned
      </span>
    );
  }

  const formattedDate = formatScheduledDate(interviewStatus.scheduled_at);

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
          <Calendar size={11} className="shrink-0" />
          <span>Assigned</span>
        </span>
        {interviewStatus.status && interviewStatus.status.toUpperCase() !== "SCHEDULED" && (
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
            {interviewStatus.status.replace(/_/g, " ")}
          </span>
        )}
      </div>
      {(formattedDate || interviewStatus.job_title) && (
        <div className="text-[11px] text-slate-500 leading-tight">
          {formattedDate && <span className="font-medium text-slate-700">{formattedDate}</span>}
          {formattedDate && interviewStatus.job_title && <span> &middot; </span>}
          {interviewStatus.job_title && <span>{interviewStatus.job_title}</span>}
        </div>
      )}
    </div>
  );
}
