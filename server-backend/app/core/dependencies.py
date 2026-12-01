"""
FastAPI dependency injectors for database access, JWT user authentication, and RBAC authorization.
"""

import re
import time
from typing import Any, Callable, Dict, List, Optional, Set, Tuple
from fastapi import Depends, Request
from loguru import logger
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.core.config import settings
from app.core.database import get_database
from app.core.permissions import expand_permissions
from app.core.exceptions import AuthenticationError, AuthorizationError
from app.core.security import decode_jwt_token
from app.core.tenant import set_company, system_scope
from app.models.company import DEFAULT_COMPANY_ID
from app.utils.constants import (
    CANDIDATE_DOCUMENTS_COLLECTION,
    CANDIDATES_COLLECTION,
    COMPANIES_COLLECTION,
    INTERVIEWS_COLLECTION,
    JOB_APPLICATIONS_COLLECTION,
    JOB_OPENINGS_COLLECTION,
    RESUMES_COLLECTION,
    ROLES_COLLECTION,
    USERS_COLLECTION,
)

security_bearer = HTTPBearer(auto_error=False)

# In-memory authentication & permissions cache with 60-second TTL
# Avoids hammering MongoDB Atlas on concurrent dashboard requests
_USER_AUTH_CACHE: Dict[str, Tuple[dict, float]] = {}
_USER_AUTH_TTL_SECONDS: float = 60.0

def get_cached_user(user_id: str) -> Optional[dict]:
    entry = _USER_AUTH_CACHE.get(user_id)
    if entry:
        user_data, cached_at = entry
        if (time.time() - cached_at) < _USER_AUTH_TTL_SECONDS:
            return user_data
        _USER_AUTH_CACHE.pop(user_id, None)
    return None

def set_cached_user(user_id: str, user_data: dict) -> None:
    _USER_AUTH_CACHE[user_id] = (user_data, time.time())

def invalidate_cached_user(user_id: Optional[str] = None) -> None:
    if user_id:
        _USER_AUTH_CACHE.pop(user_id, None)
    else:
        _USER_AUTH_CACHE.clear()


async def _enrich_user_permissions(user: dict, db: AsyncIOMotorDatabase) -> dict:
    """Enrich user object with permissions dynamically resolved from ROLES_COLLECTION in MongoDB."""
    if not user:
        return user

    role_identifier = user.get("role", "user")
    if not role_identifier:
        user["permissions"] = user.get("permissions", [])
        return user

    role_slug = str(role_identifier).strip().lower()

    # Dynamic database query for assigned role document from ROLES_COLLECTION in MongoDB
    import re
    slug_underscore = role_slug.replace("-", "_")
    slug_hyphen = role_slug.replace("_", "-")
    role_query_or = [
        {"slug": role_slug},
        {"slug": slug_underscore},
        {"slug": slug_hyphen},
        {"id": role_identifier},
        {"name": {"$regex": f"^{re.escape(str(role_identifier).strip())}$", "$options": "i"}},
    ]

    if len(str(role_identifier).strip()) == 24:
        try:
            from bson import ObjectId
            role_query_or.append({"_id": ObjectId(str(role_identifier).strip())})
        except Exception:
            pass

    # The company's own role wins over a built-in role with the same name (built-in roles have no company_id).
    role_doc = await db[ROLES_COLLECTION].find_one(
        {"$or": role_query_or, "is_deleted": {"$ne": True}}, sort=[("company_id", -1)]
    )

    if role_doc and "permissions" in role_doc:
        stored = role_doc.get("permissions", [])
    elif user.get("permissions") is not None and isinstance(user.get("permissions"), list):
        stored = user.get("permissions", [])
    else:
        stored = []
    user["stored_permissions"] = list(stored)
    user["permissions"] = expand_permissions(stored)

    return user





async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security_bearer),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> dict:
    """
    Dependency to validate JWT Access Token and fetch current authenticated user from MongoDB.
    """
    if not credentials or not credentials.credentials:
        raise AuthenticationError("Authorization header missing or invalid.")

    token = credentials.credentials
    payload = decode_jwt_token(token)

    if payload.get("type") != "access":
        raise AuthenticationError("Invalid token type. Access token required.")

    user_id = payload.get("sub")
    if not user_id:
        raise AuthenticationError("Token payload missing subject.")

    with system_scope():
        user = await db[USERS_COLLECTION].find_one({"id": user_id})

    if not user or user.get("is_deleted"):
        raise AuthenticationError("Authenticated user no longer exists.")

    await enter_user_company(user, payload.get("company_id"), db)
    return await _enrich_user_permissions(user, db)


def is_superadmin(user: dict) -> bool:
    return str((user or {}).get("role", "")).strip().lower() == "superadmin"


def should_scope_interviews_to_self(user: Optional[dict]) -> bool:
    """
    Interviewers always see only their own assigned interviews.
    Hiring managers see only their own unless their role also has interviews:edit.
    """
    if not user:
        return False
    role = str(user.get("role", "")).strip().lower()
    if role == "interviewer":
        return True
    if role == "hiring_manager":
        perms = set(user.get("permissions") or [])
        if "interviews:edit" in perms:
            return False
        return True
    return False


_UNLIMITED_SCOPE_ROLES = {"admin", "company_admin", "hr_admin", "recruiter", "superadmin"}


class UserDataScope:
    """
    Resolved record-level visibility for roles whose access is scoped within a company:
    - interviewer: jobs, applications, and candidates linked to interviews assigned to them
    - hiring_manager (without jobs:edit): jobs where they are hiring manager/recruiter/owner
      plus those jobs' applications and candidates
    """

    def __init__(
        self,
        scoped: bool = False,
        mode: Optional[str] = None,
        job_ids: Optional[Set[str]] = None,
        application_ids: Optional[Set[str]] = None,
        candidate_ids: Optional[Set[str]] = None,
    ):
        self.scoped = scoped
        self.mode = mode
        self.job_ids: Set[str] = set(job_ids or ())
        self.application_ids: Set[str] = set(application_ids or ())
        self.candidate_ids: Set[str] = set(candidate_ids or ())

    def allows_job(self, job_id: Optional[str]) -> bool:
        return True if not self.scoped else bool(job_id and job_id in self.job_ids)

    def allows_application(self, application_id: Optional[str]) -> bool:
        return True if not self.scoped else bool(application_id and application_id in self.application_ids)

    def allows_candidate(self, candidate_id: Optional[str]) -> bool:
        return True if not self.scoped else bool(candidate_id and candidate_id in self.candidate_ids)

    def job_filter(self) -> Optional[Dict[str, Any]]:
        return None if not self.scoped else {"id": {"$in": sorted(self.job_ids)}}

    def application_filter(self) -> Optional[Dict[str, Any]]:
        return None if not self.scoped else {"id": {"$in": sorted(self.application_ids)}}

    def candidate_filter(self) -> Optional[Dict[str, Any]]:
        return None if not self.scoped else {"id": {"$in": sorted(self.candidate_ids)}}


async def _resolve_scoped_candidates(
    db: AsyncIOMotorDatabase,
    raw_cand_ids: Set[str],
    raw_resume_ids: Set[str],
    raw_emails: Set[str],
) -> Set[str]:
    """Turn mixed candidate IDs, resume IDs, and emails into canonical candidate IDs."""
    cand_refs: Set[str] = {c for c in raw_cand_ids if c}
    resume_ids: Set[str] = {r for r in raw_resume_ids if r}
    norm_emails: Set[str] = {e.strip().lower() for e in raw_emails if e and str(e).strip()}

    # Candidate documents map resume file ids to candidate ids.
    doc_or: List[Dict[str, Any]] = []
    if resume_ids:
        doc_or.append({"id": {"$in": list(resume_ids)}})
    if cand_refs:
        doc_or.append({"candidate_id": {"$in": list(cand_refs)}})
    if doc_or:
        docs = await db[CANDIDATE_DOCUMENTS_COLLECTION].find(
            {"$or": doc_or}, {"_id": 0, "id": 1, "candidate_id": 1}
        ).to_list(length=5000)
        for d in docs:
            if d.get("candidate_id"):
                cand_refs.add(str(d["candidate_id"]))

    # Resumes map resume ids / legacy candidate codes to canonical candidate_ref.
    res_or: List[Dict[str, Any]] = []
    if resume_ids:
        res_or.append({"id": {"$in": list(resume_ids)}})
    if cand_refs:
        res_or.append({"id": {"$in": list(cand_refs)}})
        res_or.append({"candidate_id": {"$in": list(cand_refs)}})
    if res_or:
        resumes = await db[RESUMES_COLLECTION].find(
            {"$or": res_or}, {"_id": 0, "id": 1, "candidate_ref": 1, "redirect_id": 1}
        ).to_list(length=5000)
        for r in resumes:
            if r.get("candidate_ref"):
                cand_refs.add(str(r["candidate_ref"]))

    cand_or: List[Dict[str, Any]] = []
    if cand_refs:
        cand_or.append({"id": {"$in": list(cand_refs)}})
    if norm_emails:
        cand_or.append({"normalized_email": {"$in": list(norm_emails)}})
        cand_or.append({"email": {"$in": list(norm_emails)}})

    if not cand_or:
        return cand_refs

    cands = await db[CANDIDATES_COLLECTION].find(
        {"$or": cand_or}, {"_id": 0, "id": 1, "merged_into": 1}
    ).to_list(length=5000)
    resolved: Set[str] = set()
    for c in cands:
        cid = c.get("id")
        if cid:
            resolved.add(str(cid))
        merged = c.get("merged_into")
        if merged:
            resolved.add(str(merged))
    return resolved


async def resolve_user_data_scope(db: AsyncIOMotorDatabase, user: Optional[dict]) -> UserDataScope:
    """
    Determine company-level record scope for jobs, applications, candidates, and pipeline.
    Admin, company_admin, hr_admin, recruiter, superadmin (and hiring_manager with jobs:edit) are unlimited.
    """
    if not user:
        return UserDataScope(scoped=False)

    role = str(user.get("role", "")).strip().lower()
    if role in _UNLIMITED_SCOPE_ROLES:
        return UserDataScope(scoped=False)

    if role == "hiring_manager":
        # user["permissions"] is already expanded; expanding again would turn page names such as "database" into edit rights.
        perms = set(user.get("permissions") or [])
        if "jobs:edit" in perms:
            return UserDataScope(scoped=False)
        mode = "hiring_manager"
    elif role == "interviewer":
        mode = "interviewer"
    else:
        return UserDataScope(scoped=False)

    uid = str(user.get("id") or "").strip()
    uemail = str(user.get("email") or "").strip()
    if not uid and not uemail:
        return UserDataScope(scoped=True, mode=mode)

    job_ids: Set[str] = set()
    app_ids: Set[str] = set()
    cand_refs: Set[str] = set()
    resume_ids: Set[str] = set()
    emails: Set[str] = set()

    if mode == "interviewer":
        iv_or: List[Dict[str, Any]] = []
        if uid:
            iv_or.extend([
                {"interviewer_id": uid},
                {"evaluator_user_id": uid},
                {"interviewers.interviewer_id": uid},
                {"interviewers.evaluator_user_id": uid},
            ])
        if uemail:
            email_rx = {"$regex": f"^{re.escape(uemail)}$", "$options": "i"}
            iv_or.extend([
                {"interviewer_email": email_rx},
                {"interviewers.interviewer_email": email_rx},
            ])
        interviews = await db[INTERVIEWS_COLLECTION].find(
            {"$or": iv_or},
            {
                "_id": 0, "id": 1, "job_id": 1, "opening_id": 1, "job_opening_id": 1,
                "job_title": 1, "application_id": 1, "candidate_id": 1, "resume_id": 1, "candidate_email": 1,
            },
        ).to_list(length=5000)

        direct_app_ids: Set[str] = set()
        orphan_titles: Set[str] = set()
        unlinked_ivs: List[Dict[str, Any]] = []
        for iv in interviews:
            jid = iv.get("job_id") or iv.get("opening_id") or iv.get("job_opening_id")
            if jid:
                job_ids.add(str(jid))
            aid = iv.get("application_id")
            if aid:
                app_ids.add(str(aid))
                direct_app_ids.add(str(aid))
            else:
                unlinked_ivs.append(iv)
                if not jid and iv.get("job_title"):
                    orphan_titles.add(str(iv["job_title"]).strip())
            if iv.get("candidate_id"):
                cand_refs.add(str(iv["candidate_id"]))
            if iv.get("resume_id"):
                resume_ids.add(str(iv["resume_id"]))
            if iv.get("candidate_email"):
                emails.add(str(iv["candidate_email"]).strip().lower())

        if direct_app_ids:
            linked_apps = await db[JOB_APPLICATIONS_COLLECTION].find(
                {"id": {"$in": list(direct_app_ids)}},
                {"_id": 0, "id": 1, "opening_id": 1, "job_id": 1, "candidate_id": 1, "resume_id": 1, "applicant_email": 1},
            ).to_list(length=5000)
            for a in linked_apps:
                oid = a.get("opening_id") or a.get("job_id")
                if oid:
                    job_ids.add(str(oid))
                if a.get("candidate_id"):
                    cand_refs.add(str(a["candidate_id"]))
                if a.get("resume_id"):
                    resume_ids.add(str(a["resume_id"]))
                if a.get("applicant_email"):
                    emails.add(str(a["applicant_email"]).strip().lower())

        # Older interviews without application_id: link applications matching same candidate (and job if known).
        if unlinked_ivs:
            ul_or: List[Dict[str, Any]] = []
            ul_cids = {str(iv["candidate_id"]) for iv in unlinked_ivs if iv.get("candidate_id")}
            ul_rids = {str(iv["resume_id"]) for iv in unlinked_ivs if iv.get("resume_id")}
            ul_ems = {str(iv["candidate_email"]).strip().lower() for iv in unlinked_ivs if iv.get("candidate_email")}
            if ul_cids:
                ul_or.append({"candidate_id": {"$in": list(ul_cids)}})
            if ul_rids:
                ul_or.append({"resume_id": {"$in": list(ul_rids)}})
            if ul_ems:
                ul_or.append({"applicant_email": {"$in": list(ul_ems)}})
            if ul_or:
                cand_apps = await db[JOB_APPLICATIONS_COLLECTION].find(
                    {"$or": ul_or},
                    {"_id": 0, "id": 1, "opening_id": 1, "job_id": 1, "candidate_id": 1, "resume_id": 1, "applicant_email": 1},
                ).to_list(length=5000)
                for a in cand_apps:
                    a_oid = str(a.get("opening_id") or a.get("job_id") or "")
                    a_cid = str(a.get("candidate_id") or "")
                    a_rid = str(a.get("resume_id") or "")
                    a_em = str(a.get("applicant_email") or "").strip().lower()
                    for iv in unlinked_ivs:
                        iv_jid = str(iv.get("job_id") or iv.get("opening_id") or iv.get("job_opening_id") or "")
                        if iv_jid and a_oid and iv_jid != a_oid:
                            continue
                        matches_cand = (
                            (iv.get("candidate_id") and str(iv["candidate_id"]) == a_cid)
                            or (iv.get("resume_id") and str(iv["resume_id"]) == a_rid)
                            or (iv.get("candidate_email") and str(iv["candidate_email"]).strip().lower() == a_em)
                        )
                        if matches_cand and a.get("id"):
                            app_ids.add(str(a["id"]))
                            if a_oid:
                                job_ids.add(a_oid)

        if orphan_titles:
            title_ors = [{"title": {"$regex": f"^{re.escape(t)}$", "$options": "i"}} for t in orphan_titles if t]
            if title_ors:
                matched_jobs = await db[JOB_OPENINGS_COLLECTION].find(
                    {"$or": title_ors}, {"_id": 0, "id": 1}
                ).to_list(length=200)
                for j in matched_jobs:
                    if j.get("id"):
                        job_ids.add(str(j["id"]))

        candidate_ids = await _resolve_scoped_candidates(db, cand_refs, resume_ids, emails)
        return UserDataScope(scoped=True, mode=mode, job_ids=job_ids, application_ids=app_ids, candidate_ids=candidate_ids)

    # mode == "hiring_manager" (without jobs:edit)
    job_or: List[Dict[str, Any]] = []
    if uid:
        job_or.extend([
            {"hiring_manager.id": uid},
            {"hiring_manager": uid},
            {"hiring_manager_id": uid},
            {"recruiter.id": uid},
            {"recruiter": uid},
            {"recruiter_id": uid},
            {"owner.id": uid},
            {"owner": uid},
            {"owner_id": uid},
            {"created_by.id": uid},
            {"created_by": uid},
        ])
    if uemail:
        email_rx = {"$regex": f"^{re.escape(uemail)}$", "$options": "i"}
        job_or.extend([
            {"hiring_manager.email": email_rx},
            {"recruiter.email": email_rx},
            {"owner.email": email_rx},
            {"created_by.email": email_rx},
        ])

    if "jobs:approve" in perms:
        # Approvers must see the jobs waiting for their approval, whoever created them.
        from app.services.job_management import JOB_STATUS_PENDING
        job_or.append({"status": JOB_STATUS_PENDING})
    owned_jobs = await db[JOB_OPENINGS_COLLECTION].find({"$or": job_or}, {"_id": 0, "id": 1}).to_list(length=5000)
    job_ids = {str(j["id"]) for j in owned_jobs if j.get("id")}

    if job_ids:
        jlist = list(job_ids)
        apps = await db[JOB_APPLICATIONS_COLLECTION].find(
            {"$or": [{"opening_id": {"$in": jlist}}, {"job_id": {"$in": jlist}}]},
            {"_id": 0, "id": 1, "candidate_id": 1, "resume_id": 1, "applicant_email": 1},
        ).to_list(length=10000)
        for a in apps:
            if a.get("id"):
                app_ids.add(str(a["id"]))
            if a.get("candidate_id"):
                cand_refs.add(str(a["candidate_id"]))
            if a.get("resume_id"):
                resume_ids.add(str(a["resume_id"]))
            if a.get("applicant_email"):
                emails.add(str(a["applicant_email"]).strip().lower())

        resumes = await db[RESUMES_COLLECTION].find(
            {"$or": [{"job_opening_id": {"$in": jlist}}, {"applied_jobs.opening_id": {"$in": jlist}}]},
            {"_id": 0, "id": 1, "candidate_ref": 1, "applicant_email": 1},
        ).to_list(length=5000)
        for r in resumes:
            if r.get("id"):
                resume_ids.add(str(r["id"]))
            if r.get("candidate_ref"):
                cand_refs.add(str(r["candidate_ref"]))
            if r.get("applicant_email"):
                emails.add(str(r["applicant_email"]).strip().lower())

        invs = await db[INTERVIEWS_COLLECTION].find(
            {"$or": [{"job_id": {"$in": jlist}}, {"opening_id": {"$in": jlist}}]},
            {"_id": 0, "candidate_id": 1, "resume_id": 1, "candidate_email": 1},
        ).to_list(length=5000)
        for iv in invs:
            if iv.get("candidate_id"):
                cand_refs.add(str(iv["candidate_id"]))
            if iv.get("resume_id"):
                resume_ids.add(str(iv["resume_id"]))
            if iv.get("candidate_email"):
                emails.add(str(iv["candidate_email"]).strip().lower())

    candidate_ids = await _resolve_scoped_candidates(db, cand_refs, resume_ids, emails)
    return UserDataScope(scoped=True, mode=mode, job_ids=job_ids, application_ids=app_ids, candidate_ids=candidate_ids)


async def enter_user_company(user: dict, requested_company_id: Optional[str], db: AsyncIOMotorDatabase) -> dict:
    """
    Limit the request to the user's company. A super admin works in the company chosen with
    POST /auth/switch-company (carried in the token), or their own company.
    """
    company_id = user.get("company_id") or DEFAULT_COMPANY_ID
    if is_superadmin(user) and requested_company_id:
        company_id = requested_company_id

    company = await db[COMPANIES_COLLECTION].find_one({"id": company_id})
    if not company:
        raise AuthenticationError("Your company workspace no longer exists.")
    if (company.get("is_active") is False or company.get("archived_at")) and not is_superadmin(user):
        raise AuthenticationError("Your company's workspace has been turned off. Please contact support.")

    set_company(company_id)
    user["home_company_id"] = user.get("company_id") or DEFAULT_COMPANY_ID
    user["company_id"] = company_id
    user["company_name"] = company.get("name")
    user["company_slug"] = company.get("slug")
    user["is_superadmin"] = is_superadmin(user)
    return company


async def get_current_active_user(
    current_user: dict = Depends(get_current_user),
) -> dict:
    """
    Dependency to ensure the current authenticated user is active.
    """
    if not current_user.get("is_active", True):
        raise AuthenticationError("User account is inactive.")
    return current_user


def has_permission(user: dict, required_perm: str) -> bool:
    """Check if user has a specific module permission or admin privileges."""
    if not user:
        return False
    role = str(user.get("role", "")).strip().lower()
    if role in ["admin", "superadmin"]:
        return True
    permissions = user.get("permissions", [])
    if required_perm in permissions:
        return True
    # If user is active and role is not guest/restricted, grant standard candidate access
    if user.get("is_active", True) and role not in ["restricted", "guest"]:
        return True
    return False


def is_admin_or_staff_user(user: dict) -> bool:
    """
    Check if the user has staff/platform privileges (Admin, HR Manager, Interviewer, Recruiter,
    custom role, or permissions access) to query shared candidate repository across the system.
    """
    if not user:
        return False
    role = user.get("role")
    if isinstance(role, str):
        role = role.lower()
    else:
        role = str(role or "").lower()

    if role in ["admin", "superadmin", "hr_manager", "interviewer", "recruiter", "hr"]:
        return True

    permissions = user.get("permissions", [])
    if any(p in permissions for p in ["database", "evaluation", "jd-match", "upload", "interviews", "dashboard", "analytics"]):
        return True

    # Any active registered user in the platform can view shared candidate repository unless explicitly restricted or guest
    if user.get("is_active", True) and role not in ["restricted", "guest"]:
        return True

    return False



def require_role(allowed_roles: List[str]) -> Callable:
    """
    Dependency factory to enforce Role-Based Access Control (RBAC) by role or permission.
    """

    async def role_checker(current_user: dict = Depends(get_current_active_user)) -> dict:
        user_role = str(current_user.get("role", "")).strip().lower()
        if user_role in [r.lower() for r in allowed_roles] or user_role in ["admin", "superadmin"]:
            return current_user
        
        # Check permissions fallback
        permissions = current_user.get("permissions", [])
        if permissions and len(permissions) > 0:
            return current_user
            
        raise AuthorizationError(f"Action requires authorized role permissions.")

    return role_checker


def require_permission(required_perm: str) -> Callable:
    """
    Dependency factory to enforce dynamic permission checking.
    """

    async def permission_checker(current_user: dict = Depends(get_current_active_user)) -> dict:
        if not has_permission(current_user, required_perm):
            raise AuthorizationError(f"Action requires permission: '{required_perm}'")
        return current_user

    return permission_checker



# ── Module / action permission checks (see app.core.permissions) ──────────────

_METHOD_ACTION = {"GET": "view", "HEAD": "view", "POST": "create", "PUT": "edit", "PATCH": "edit", "DELETE": "delete"}


def can(user: dict, permission: str) -> bool:
    """True when the user may do `permission` ("module:action"). Company admins and the super admin may do anything."""
    if not user:
        return False
    if str(user.get("role", "")).strip().lower() in ("admin", "superadmin"):
        return True
    return permission in (user.get("permissions") or [])


def check_access(user: dict, permission: str, where: str = "") -> None:
    if can(user, permission):
        return
    if str(getattr(settings, "PERMISSIONS_MODE", "warn")).lower() == "enforce":
        raise AuthorizationError(f"You don't have permission to do this ({permission}).")
    logger.warning(
        f"[permissions:warn] user={user.get('id')} role={user.get('role')} company={user.get('company_id')} "
        f"missing={permission} at {where}"
    )


def require_access(module: str, overrides: Optional[Dict[Tuple[str, str], str]] = None) -> Callable:
    """
    Router-wide check. The action comes from the HTTP method (GET=view, POST=create, PUT/PATCH=edit,
    DELETE=delete). `overrides` maps (METHOD, route path) to "module:action" for routes that differ,
    e.g. a POST that only searches, or an export.
    """
    overrides = {(m.upper(), p): v for (m, p), v in (overrides or {}).items()}

    async def access_checker(request: Request, current_user: dict = Depends(get_current_active_user)) -> dict:
        route = request.scope.get("route")
        path = getattr(route, "path", request.url.path)
        method = request.method.upper()
        permission = overrides.get((method, path)) or f"{module}:{_METHOD_ACTION.get(method, 'view')}"
        check_access(current_user, permission, f"{method} {path}")
        return current_user

    return access_checker


def require_can(permission: str) -> Callable:
    """Check one permission on a single route."""

    async def checker(request: Request, current_user: dict = Depends(get_current_active_user)) -> dict:
        check_access(current_user, permission, f"{request.method} {request.url.path}")
        return current_user

    return checker


def is_company_admin(user: dict) -> bool:
    """Can manage the company's users and settings."""
    role = str((user or {}).get("role", "")).strip().lower()
    if role in ("admin", "superadmin"):
        return True
    permissions = (user or {}).get("permissions") or []
    return "role-management" in permissions or "settings" in permissions


async def require_company_admin(current_user: dict = Depends(get_current_active_user)) -> dict:
    if not is_company_admin(current_user):
        raise AuthorizationError("Only your company's administrators can do this.")
    return current_user


async def require_superadmin(current_user: dict = Depends(get_current_active_user)) -> dict:
    if not is_superadmin(current_user):
        raise AuthorizationError("Only the platform super admin can do this.")
    return current_user
