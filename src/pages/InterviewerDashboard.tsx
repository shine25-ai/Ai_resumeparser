import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  CalendarClock,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  User,
  Video,
} from "lucide-react";
import { apiFetch, BASE_URL, getInterviews } from "../utils/Api";
import { getPanelView, type PanelView } from "../utils/phase8Api";
import { todayIso } from "../utils/interviewState";
import { viewerTimeFor } from "../utils/timezones";
import { getStoredUser } from "../components/shell/navigation";
import { Badge, btnPrimary, btnSecondary, statusTone } from "../components/interview/interviewUi";
import type { InterviewItem } from "../types/interview";

interface PendingEvaluation {
  interview: InterviewItem;
  draftSaved: boolean;
}

const formatTimeLabel = (hhmm?: string): string => {
  if (!hhmm || !hhmm.includes(":")) return hhmm || "—";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
};

const nowHHMM = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
};

const isAssignedToUser = (interview: InterviewItem, userId: string, userEmail: string): boolean => {
  const extraId = (interview as InterviewItem & { evaluator_user_id?: string }).evaluator_user_id;
  if (userId && (interview.interviewer_id === userId || extraId === userId)) return true;
  if (userEmail && interview.interviewer_email?.toLowerCase() === userEmail) return true;
  return (interview.interviewers || []).some((member) => {
    const memberExtraId = (member as { evaluator_user_id?: string }).evaluator_user_id;
    if (userId && (member.interviewer_id === userId || memberExtraId === userId)) return true;
    return Boolean(userEmail && member.interviewer_email?.toLowerCase() === userEmail);
  });
};

const hasLegacyInterviewerFeedback = (interview: InterviewItem, userId: string, userEmail: string): boolean => {
  const match = (interview.interviewers || []).find(
    (m) => (userId && m.interviewer_id === userId) || (userEmail && m.interviewer_email?.toLowerCase() === userEmail),
  );
  if (match) return (match.rating ?? 0) > 0 || Boolean(match.feedback) || Boolean(match.recommendation);
  return (interview.rating ?? 0) > 0 || Boolean(interview.recommendation && interview.recommendation !== "Pending");
};

export default function InterviewerDashboard() {
  const storedUser = getStoredUser();
  const [me, setMe] = useState<{ id?: string; full_name?: string; email?: string }>({
    id: (storedUser as { id?: string } | null)?.id,
    full_name: storedUser?.full_name,
    email: storedUser?.email,
  });
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [panelViews, setPanelViews] = useState<Record<string, PanelView | null>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meRes, listRes] = await Promise.all([
        apiFetch(`${BASE_URL}/users/me`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        getInterviews({ limit: 500 }),
      ]);

      const stored = getStoredUser();
      const resolvedMe = (meRes?.data || meRes || {}) as { id?: string; full_name?: string; email?: string };
      const activeId = resolvedMe.id || (stored as { id?: string } | null)?.id || "";
      const activeEmail = (resolvedMe.email || stored?.email || "").trim().toLowerCase();
      if (resolvedMe.id || resolvedMe.email || resolvedMe.full_name) {
        setMe((prev) => ({ ...prev, ...resolvedMe }));
      }

      const rawList = listRes?.data || listRes;
      const items = (Array.isArray(rawList) ? rawList : rawList?.interviews || []) as InterviewItem[];
      const withViewerTimes = items.map((item) => {
        const local = viewerTimeFor(item.scheduled_date, item.scheduled_time, item.timezone);
        return { ...item, viewer_date: local.date, viewer_time: local.time };
      });
      setInterviews(withViewerTimes);

      const today = todayIso();
      const currentHHMM = nowHHMM();
      const mine = withViewerTimes.filter((item) => isAssignedToUser(item, activeId, activeEmail));
      const candidatePast = mine
        .filter((item) => {
          if (item.status === "CANCELLED" || item.status === "NO_SHOW") return false;
          if (item.status === "COMPLETED") return true;
          const date = item.viewer_date || item.scheduled_date || "";
          const time = item.viewer_time || item.scheduled_time || "00:00";
          return date < today || (date === today && time <= currentHHMM);
        })
        .slice(0, 50);

      if (candidatePast.length > 0) {
        const views = await Promise.all(
          candidatePast.map(async (item) => {
            const view = await getPanelView(item.id).catch(() => null);
            return [item.id, view] as const;
          }),
        );
        setPanelViews(Object.fromEntries(views));
      } else {
        setPanelViews({});
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load your interviews.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const myId = me.id || "";
  const myEmail = (me.email || "").trim().toLowerCase();
  const today = todayIso();
  const currentHHMM = nowHHMM();

  const assignedInterviews = useMemo(
    () => interviews.filter((item) => isAssignedToUser(item, myId, myEmail)),
    [interviews, myId, myEmail],
  );

  const myUpcoming = useMemo(() => {
    return assignedInterviews
      .filter((item) => {
        if (item.status === "CANCELLED" || item.status === "NO_SHOW" || item.status === "COMPLETED") return false;
        const date = item.viewer_date || item.scheduled_date || "";
        return date >= today;
      })
      .sort((a, b) => {
        const aKey = `${a.viewer_date || a.scheduled_date} ${a.viewer_time || a.scheduled_time}`;
        const bKey = `${b.viewer_date || b.scheduled_date} ${b.viewer_time || b.scheduled_time}`;
        return aKey.localeCompare(bKey);
      });
  }, [assignedInterviews, today]);

  const todayCount = useMemo(
    () => myUpcoming.filter((item) => (item.viewer_date || item.scheduled_date) === today).length,
    [myUpcoming, today],
  );

  const pendingEvaluations = useMemo<PendingEvaluation[]>(() => {
    return assignedInterviews
      .filter((item) => {
        if (item.status === "CANCELLED" || item.status === "NO_SHOW") return false;
        const date = item.viewer_date || item.scheduled_date || "";
        const time = item.viewer_time || item.scheduled_time || "00:00";
        const isCompletedOrPast = item.status === "COMPLETED" || date < today || (date === today && time <= currentHHMM);
        if (!isCompletedOrPast) return false;

        const panelView = panelViews[item.id];
        if (panelView) {
          const ownEval = panelView.evaluations.find((ev) => ev.interviewer_user_id === myId);
          return ownEval?.status !== "SUBMITTED";
        }
        return !hasLegacyInterviewerFeedback(item, myId, myEmail);
      })
      .sort((a, b) => {
        const aKey = `${a.viewer_date || a.scheduled_date} ${a.viewer_time || a.scheduled_time}`;
        const bKey = `${b.viewer_date || b.scheduled_date} ${b.viewer_time || b.scheduled_time}`;
        return bKey.localeCompare(aKey);
      })
      .map((interview) => {
        const panelView = panelViews[interview.id];
        const ownEval = panelView?.evaluations.find((ev) => ev.interviewer_user_id === myId);
        return { interview, draftSaved: ownEval?.status === "DRAFT" };
      });
  }, [assignedInterviews, panelViews, myId, myEmail, today, currentHHMM]);

  return (
    <div className="space-y-6 font-sans text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {me.full_name ? `Welcome back, ${me.full_name}` : "Interviewer Dashboard"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Your scheduled interview sessions and pending evaluations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/interviews/calendar" className={btnSecondary}>
            <Calendar className="w-3.5 h-3.5" />
            Interview Calendar
          </Link>
          <button type="button" onClick={() => void load()} disabled={loading} className={btnSecondary}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Today&apos;s Interviews</span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{loading ? "—" : todayCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Upcoming Interviews</span>
            <CalendarClock className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{loading ? "—" : myUpcoming.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Evaluations to Submit</span>
            <ClipboardCheck className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{loading ? "—" : pendingEvaluations.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">My interviews</h2>
              <p className="text-xs text-slate-500 mt-0.5">Today&apos;s and upcoming sessions on your panel</p>
            </div>
            <Link to="/interviews/calendar" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              Full calendar &rarr;
            </Link>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              Loading interviews...
            </div>
          ) : myUpcoming.length === 0 ? (
            <div className="py-12 px-5 text-center text-xs text-slate-500">
              No interviews scheduled for today or upcoming days.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {myUpcoming.map((item) => {
                const displayDate = item.viewer_date || item.scheduled_date;
                const displayTime = formatTimeLabel(item.viewer_time || item.scheduled_time);
                const isToday = displayDate === today;
                const candidateHref = item.resume_id || item.candidate_id ? `/candidates/${item.resume_id || item.candidate_id}` : null;

                return (
                  <li key={item.id} className="px-5 py-3.5 hover:bg-slate-50/70 transition-colors">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 truncate">{item.candidate_name}</span>
                          {isToday && <Badge tone="violet">Today</Badge>}
                          <Badge tone={statusTone(item.status)}>{item.status.replace(/_/g, " ")}</Badge>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {item.job_title} · Round {item.round_number}
                          {item.interview_type ? ` (${item.interview_type})` : ""}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {displayDate} at {displayTime}
                          </span>
                          {item.meeting_link && (
                            <a
                              href={item.meeting_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                            >
                              <Video className="w-3.5 h-3.5" />
                              Join meeting
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {candidateHref && (
                          <Link to={candidateHref} className={btnSecondary}>
                            <User className="w-3.5 h-3.5" />
                            Candidate
                          </Link>
                        )}
                        <Link
                          to={`/interviews/evaluations?interview=${encodeURIComponent(item.id)}`}
                          className={btnPrimary}
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          Evaluate
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Evaluations to submit</h2>
              <p className="text-xs text-slate-500 mt-0.5">Completed and past interviews awaiting your feedback</p>
            </div>
            <Link to="/interviews/evaluations" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              All evaluations &rarr;
            </Link>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              Checking evaluations...
            </div>
          ) : pendingEvaluations.length === 0 ? (
            <div className="py-12 px-5 text-center text-xs text-slate-500">
              You have no pending evaluations to submit.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pendingEvaluations.map(({ interview, draftSaved }) => {
                const displayDate = interview.viewer_date || interview.scheduled_date;
                const displayTime = formatTimeLabel(interview.viewer_time || interview.scheduled_time);
                const candidateHref =
                  interview.resume_id || interview.candidate_id
                    ? `/candidates/${interview.resume_id || interview.candidate_id}`
                    : null;

                return (
                  <li key={interview.id} className="px-5 py-3.5 hover:bg-slate-50/70 transition-colors">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 truncate">{interview.candidate_name}</span>
                          {draftSaved ? (
                            <Badge tone="amber">Draft saved</Badge>
                          ) : (
                            <Badge tone="rose">Pending evaluation</Badge>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {interview.job_title} · Round {interview.round_number}
                          {interview.interview_type ? ` (${interview.interview_type})` : ""}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {displayDate} at {displayTime}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {candidateHref && (
                          <Link to={candidateHref} className={btnSecondary}>
                            <User className="w-3.5 h-3.5" />
                            Candidate
                          </Link>
                        )}
                        <Link
                          to={`/interviews/evaluations?interview=${encodeURIComponent(interview.id)}`}
                          className={btnPrimary}
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          Submit evaluation
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
