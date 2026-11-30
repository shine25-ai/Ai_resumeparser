"""
Custom Reports Service (Screen 20 — Custom Reports Tab).

Builds tenant-scoped ad-hoc report aggregations over `job_applications`, `interviews`,
and `job_openings` and manages per-company saved report definitions in `saved_reports`.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.core.database import get_database
from app.core.exceptions import BadRequestError, NotFoundError
from app.core.tenant import TenantScopeError, current_company_id
from app.utils.constants import (
    INTERVIEWS_COLLECTION,
    JOB_APPLICATIONS_COLLECTION,
    JOB_OPENINGS_COLLECTION,
)
from app.utils.helpers import generate_uuid, utc_now

SAVED_REPORTS_COLLECTION = "saved_reports"
VALID_DIMENSIONS = ("stage", "source", "department", "job", "recruiter", "month")
VALID_METRICS = ("applications", "hires", "interviews")


def _parse_utc_dt(value: Any, *, end_of_day: bool = False) -> Optional[datetime]:
    """Parse ISO string, YYYY-MM-DD, or datetime into timezone-aware UTC datetime."""
    if not value:
        return None
    if isinstance(value, datetime):
        dt = value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return dt
    s = str(value).strip()
    if not s:
        return None
    try:
        if len(s) == 10 and s[4] == "-" and s[7] == "-":
            dt = datetime.strptime(s, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            if end_of_day:
                dt = dt.replace(hour=23, minute=59, second=59, microsecond=999999)
            return dt
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        try:
            dt = datetime.strptime(s[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
            if end_of_day:
                dt = dt.replace(hour=23, minute=59, second=59, microsecond=999999)
            return dt
        except Exception:
            return None


def _job_uid(job_doc: Dict[str, Any]) -> str:
    return str(job_doc.get("id") or job_doc.get("opening_id") or "")


def _job_dept(job_doc: Dict[str, Any]) -> str:
    return (job_doc.get("department") or "").strip() or "Other"


def _job_recruiter(job_doc: Dict[str, Any]) -> Tuple[Optional[str], str]:
    cb = job_doc.get("created_by") or {}
    if isinstance(cb, dict):
        rid = cb.get("id")
        if rid:
            return str(rid), str(cb.get("name") or cb.get("email") or rid)
    return None, "Unassigned"


def _clean_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {k: v for k, v in doc.items() if k != "_id"}


class CustomReportService:
    """Computes tenant-scoped custom reports and persists saved report configurations."""

    def __init__(self, db: Optional[Any] = None):
        self._db = db

    def _get_db(self) -> Any:
        return self._db if self._db is not None else get_database()

    @staticmethod
    def _require_company_id() -> str:
        cid = current_company_id()
        if not cid:
            raise TenantScopeError("'saved_reports' was used before the company was known.")
        return cid

    @staticmethod
    def _resolve_range(date_from: Optional[str], date_to: Optional[str]) -> Tuple[datetime, datetime]:
        now_utc = utc_now()
        dt_to = _parse_utc_dt(date_to, end_of_day=True) if date_to else now_utc
        if date_to and dt_to is None:
            raise BadRequestError("Invalid date_to format. Use YYYY-MM-DD.")
        dt_from = _parse_utc_dt(date_from, end_of_day=False) if date_from else (dt_to - timedelta(days=90))
        if date_from and dt_from is None:
            raise BadRequestError("Invalid date_from format. Use YYYY-MM-DD.")
        if dt_from > dt_to:
            raise BadRequestError("date_from cannot be after date_to.")
        return dt_from, dt_to

    async def run_custom_report(
        self,
        *,
        dimension: str,
        metric: str,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        filters: Optional[Dict[str, Optional[str]]] = None,
    ) -> Dict[str, Any]:
        if dimension not in VALID_DIMENSIONS:
            raise BadRequestError(f"Unsupported dimension '{dimension}'.")
        if metric not in VALID_METRICS:
            raise BadRequestError(f"Unsupported metric '{metric}'.")

        dt_from, dt_to = self._resolve_range(date_from, date_to)
        db = self._get_db()
        filters = filters or {}
        dept_filter = (filters.get("department") or "").strip()
        job_filter = (filters.get("job_id") or "").strip()
        rec_filter = (filters.get("recruiter_id") or "").strip()
        if dept_filter == "all":
            dept_filter = ""
        if job_filter == "all":
            job_filter = ""
        if rec_filter == "all":
            rec_filter = ""
        has_job_filter = bool(dept_filter or job_filter or rec_filter)

        all_jobs = await db[JOB_OPENINGS_COLLECTION].find(
            {},
            {"_id": 0, "id": 1, "opening_id": 1, "title": 1, "department": 1, "created_by": 1},
        ).to_list(length=None)

        job_by_id: Dict[str, Dict[str, Any]] = {}
        filtered_job_ids: List[str] = []
        for j in all_jobs:
            jid = _job_uid(j)
            if not jid:
                continue
            job_by_id[jid] = j
            if job_filter and jid != job_filter:
                continue
            if dept_filter and _job_dept(j) != dept_filter:
                continue
            if rec_filter:
                rid, _ = _job_recruiter(j)
                if rid != rec_filter:
                    continue
            filtered_job_ids.append(jid)

        if has_job_filter and not filtered_job_ids:
            return {
                "dimension": dimension,
                "metric": metric,
                "date_from": dt_from.strftime("%Y-%m-%d"),
                "date_to": dt_to.strftime("%Y-%m-%d"),
                "rows": [],
                "total": 0,
            }

        job_query = (
            {"$or": [{"opening_id": {"$in": filtered_job_ids}}, {"job_id": {"$in": filtered_job_ids}}]}
            if has_job_filter
            else {}
        )

        items_with_ts: List[Tuple[Dict[str, Any], datetime]] = []

        if metric in ("applications", "hires"):
            apps = await db[JOB_APPLICATIONS_COLLECTION].find(
                job_query,
                {
                    "_id": 0,
                    "id": 1,
                    "opening_id": 1,
                    "job_id": 1,
                    "opening_title": 1,
                    "candidate_id": 1,
                    "submitted_at": 1,
                    "applied_at": 1,
                    "created_at": 1,
                    "heard_from": 1,
                    "source": 1,
                    "stage_id": 1,
                    "stage_name": 1,
                    "stage": 1,
                    "stage_updated_at": 1,
                    "hired_at": 1,
                },
            ).to_list(length=None)

            for app in apps:
                if metric == "hires":
                    sid = str(app.get("stage_id") or app.get("stage") or "").strip().lower()
                    h_dt = _parse_utc_dt(app.get("hired_at"))
                    if h_dt is not None:
                        if sid and sid != "hired":
                            continue
                        ts = h_dt
                    elif sid == "hired":
                        ts = _parse_utc_dt(
                            app.get("stage_updated_at")
                            or app.get("submitted_at")
                            or app.get("applied_at")
                            or app.get("created_at")
                        )
                    else:
                        continue
                else:
                    ts = _parse_utc_dt(
                        app.get("submitted_at") or app.get("applied_at") or app.get("created_at")
                    )

                if ts and dt_from <= ts <= dt_to:
                    items_with_ts.append((app, ts))

        else:
            int_query: Dict[str, Any] = {"status": {"$ne": "CANCELLED"}}
            if job_query:
                int_query = {"$and": [int_query, job_query]}
            interviews = await db[INTERVIEWS_COLLECTION].find(
                int_query,
                {
                    "_id": 0,
                    "id": 1,
                    "candidate_id": 1,
                    "job_id": 1,
                    "opening_id": 1,
                    "job_title": 1,
                    "status": 1,
                    "interview_type": 1,
                    "scheduled_date": 1,
                    "created_at": 1,
                },
            ).to_list(length=None)

            for inv in interviews:
                ts = _parse_utc_dt(inv.get("scheduled_date")) or _parse_utc_dt(inv.get("created_at"))
                if ts and dt_from <= ts <= dt_to:
                    items_with_ts.append((inv, ts))

        # Lookup application source by (candidate_id, job_id) when grouping interviews by source.
        source_by_pair: Dict[Tuple[str, str], str] = {}
        if metric == "interviews" and dimension == "source" and items_with_ts:
            cand_apps = await db[JOB_APPLICATIONS_COLLECTION].find(
                {},
                {"_id": 0, "candidate_id": 1, "opening_id": 1, "job_id": 1, "heard_from": 1, "source": 1},
            ).to_list(length=None)
            for a in cand_apps:
                cid_val = str(a.get("candidate_id") or "")
                jid_val = str(a.get("opening_id") or a.get("job_id") or "")
                if cid_val and jid_val:
                    src = (a.get("heard_from") or "").strip() or (a.get("source") or "").strip() or "Other"
                    source_by_pair[(cid_val, jid_val)] = src

        counts: Dict[str, int] = {}
        month_sort_keys: Dict[str, Tuple[int, int]] = {}

        for item, ts in items_with_ts:
            jid = str(item.get("opening_id") or item.get("job_id") or "")
            job = job_by_id.get(jid, {})

            if dimension == "stage":
                if metric == "interviews":
                    label = (item.get("status") or "SCHEDULED").strip().title()
                else:
                    label = (
                        item.get("stage_name")
                        or item.get("stage")
                        or item.get("stage_id")
                        or "Applied"
                    ).strip()
            elif dimension == "source":
                if metric == "interviews":
                    cid_val = str(item.get("candidate_id") or "")
                    label = source_by_pair.get((cid_val, jid), "Other")
                else:
                    label = (item.get("heard_from") or "").strip() or (item.get("source") or "").strip() or "Other"
            elif dimension == "department":
                label = _job_dept(job) if job else "Other"
            elif dimension == "job":
                label = (job.get("title") or item.get("opening_title") or item.get("job_title") or "Unassigned").strip()
            elif dimension == "recruiter":
                _, rname = _job_recruiter(job) if job else (None, "Unassigned")
                label = rname
            else:  # month
                label = ts.strftime("%b %Y")
                month_sort_keys[label] = (ts.year, ts.month)

            counts[label] = counts.get(label, 0) + 1

        if dimension == "month":
            sorted_items = sorted(counts.items(), key=lambda kv: month_sort_keys[kv[0]])
        else:
            sorted_items = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))

        rows = [{"label": label, "value": value} for label, value in sorted_items]
        return {
            "dimension": dimension,
            "metric": metric,
            "date_from": dt_from.strftime("%Y-%m-%d"),
            "date_to": dt_to.strftime("%Y-%m-%d"),
            "rows": rows,
            "total": sum(r["value"] for r in rows),
        }

    # ── Saved Reports (per company) ─────────────────────────────────────────

    async def list_saved_reports(self) -> List[Dict[str, Any]]:
        cid = self._require_company_id()
        db = self._get_db()
        docs = await db[SAVED_REPORTS_COLLECTION].find(
            {"company_id": cid},
            {"_id": 0},
        ).sort("created_at", -1).to_list(length=200)
        return [_clean_doc(d) for d in docs]

    async def create_saved_report(
        self,
        *,
        name: str,
        config: Dict[str, Any],
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        cid = self._require_company_id()
        clean_name = (name or "").strip()
        if not clean_name:
            raise BadRequestError("Report name is required.")

        db = self._get_db()
        doc = {
            "id": generate_uuid(),
            "company_id": cid,
            "name": clean_name,
            "config": config,
            "created_by": {
                "id": actor.get("id"),
                "name": actor.get("full_name") or actor.get("name") or actor.get("email") or "User",
            },
            "created_at": utc_now().isoformat(),
        }
        await db[SAVED_REPORTS_COLLECTION].insert_one(dict(doc))
        return _clean_doc(doc)

    async def delete_saved_report(self, report_id: str, actor: Optional[Dict[str, Any]] = None) -> Dict[str, bool]:
        """Only the person who saved a report, or a company admin, can delete it."""
        cid = self._require_company_id()
        db = self._get_db()
        query: Dict[str, Any] = {"id": report_id, "company_id": cid}
        if actor is not None and (actor.get("role") or "") not in ("admin", "company_admin", "hr_admin", "superadmin"):
            query["created_by.id"] = actor.get("id")
        result = await db[SAVED_REPORTS_COLLECTION].delete_one(query)
        if getattr(result, "deleted_count", 0) == 0:
            raise NotFoundError("Saved report not found.")
        return {"deleted": True}
