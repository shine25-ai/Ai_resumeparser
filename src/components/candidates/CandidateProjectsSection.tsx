import { FolderGit2 } from "lucide-react";
import type { CandidateProject } from "../../utils/candidatesApi";

interface CandidateProjectsSectionProps {
  projects?: CandidateProject[] | null;
}

/** Displays parsed or edited candidate projects with empty state when absent. */
export default function CandidateProjectsSection({ projects }: CandidateProjectsSectionProps) {
  const list = Array.isArray(projects) ? projects : [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
        <FolderGit2 size={18} className="text-indigo-600" />
        <span>Projects ({list.length})</span>
      </h3>

      {list.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {list.map((proj, idx) => {
            const title = proj.name || proj.title || `Project #${idx + 1}`;
            const technologies = Array.isArray(proj.technologies)
              ? proj.technologies
              : Array.isArray(proj.tech_stack)
                ? proj.tech_stack
                : [];

            return (
              <div
                key={`${title}-${idx}`}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="font-bold text-sm text-slate-900">{title}</div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {proj.role && (
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {proj.role}
                      </span>
                    )}
                    {proj.duration && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {proj.duration}
                      </span>
                    )}
                  </div>
                </div>

                {proj.description && (
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                    {proj.description}
                  </p>
                )}

                {technologies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {technologies.map((tech, tIdx) => (
                      <span
                        key={`${tech}-${tIdx}`}
                        className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-slate-400">No projects recorded for this candidate.</p>
      )}
    </div>
  );
}
