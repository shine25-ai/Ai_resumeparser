"""Tests for resilient InterviewResponse serialization (Task 3) and role-based interview scoping (Task 4)."""

from datetime import datetime, timedelta, timezone
from typing import Any, cast

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import db_manager
from app.core.permissions import DEFAULT_ROLE_PERMISSIONS
from app.core.security import create_access_token
from app.core.tenant import ScopedDatabase, company_scope
from app.main import app
from app.repositories.interview_repository import InterviewRepository
from app.services.dashboard_service import DashboardService
from app.services.interview_service import InterviewService
from app.utils.constants import COMPANIES_COLLECTION, INTERVIEWS_COLLECTION, ROLES_COLLECTION, USERS_COLLECTION
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio

CO = "acme"


def _base_interview(iid: str, **extra) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    future_date = (datetime.now(timezone.utc) + timedelta(days=2)).strftime("%Y-%m-%d")
    doc = {
        "id": iid,
        "company_id": CO,
        "candidate_id": "cand-1",
        "candidate_name": "Priya Sharma",
        "job_id": "job-1",
        "job_title": "Backend Engineer",
        "round_number": 1,
        "scheduled_date": future_date,
        "scheduled_time": "10:00",
        "timezone": "Asia/Kolkata",
        "duration_minutes": 60,
        "interviewer_id": "u-other",
        "interviewer_name": "Default Interviewer",
        "status": "SCHEDULED",
        "interviewers": [],
        "created_at": now,
        "updated_at": now,
    }
    doc.update(extra)
    return doc


@pytest.fixture
def fake_db(monkeypatch):
    fdb = FakeDatabase()
    monkeypatch.setattr(db_manager, "db", fdb)
    monkeypatch.setattr(db_manager, "get_raw_db", lambda: fdb)
    monkeypatch.setattr(db_manager, "get_db", lambda: ScopedDatabase(cast(Any, fdb)))
    DashboardService.invalidate_cache()
    return fdb


async def test_filter_interviews_and_history_repair_panel_and_skip_bad_rows(fake_db):
    fake_db[INTERVIEWS_COLLECTION].docs = [
        _base_interview(
            "iv-repair",
            interviewers=[
                {"interviewer_id": "p1", "name": "Alice Name"},
                {"interviewer_id": "p2", "evaluator_name": "Bob Eval"},
                {"interviewer_id": "p3", "interviewer_email": "carol@acme.com"},
                {"interviewer_id": "p4"},  # no name/evaluator_name/email -> dropped
            ],
        ),
        # Genuinely broken row (missing candidate_name, scheduled_date, interviewer_name)
        {"id": "iv-broken", "company_id": CO, "scheduled_date": "2026-12-01", "status": "SCHEDULED"},
        _base_interview("iv-good"),
    ]

    db = ScopedDatabase(cast(Any, fake_db))
    svc = InterviewService(InterviewRepository(cast(Any, db)))

    with company_scope(CO):
        listed = await svc.filter_interviews(limit=50)
        assert [i.id for i in listed.interviews] == ["iv-repair", "iv-good"]
        repaired = listed.interviews[0]
        assert [p.interviewer_name for p in repaired.interviewers] == [
            "Alice Name",
            "Bob Eval",
            "carol@acme.com",
        ]

        history = await svc.get_candidate_history("cand-1")
        assert len(history.rounds) == 2


def _seed_roles_and_users(fdb: FakeDatabase):
    fdb[COMPANIES_COLLECTION].docs.append({"id": CO, "name": "Acme", "slug": "acme", "is_active": True})
    fdb[COMPANIES_COLLECTION].docs.append({"id": "acme2", "name": "Acme 2", "slug": "acme2", "is_active": True})
    for slug in ("admin", "recruiter", "hr_admin", "hiring_manager", "interviewer"):
        fdb[ROLES_COLLECTION].docs.append({
            "id": f"role-{slug}",
            "slug": slug,
            "name": slug,
            "company_id": None,
            "permissions": DEFAULT_ROLE_PERMISSIONS[slug],
        })
    fdb[ROLES_COLLECTION].docs.append({
        "id": "role-hm-viewall",
        "slug": "hiring_manager",
        "name": "hiring_manager",
        "company_id": "acme2",
        "permissions": [*DEFAULT_ROLE_PERMISSIONS["hiring_manager"], "interviews:edit"],
    })
    fdb[USERS_COLLECTION].docs.extend([
        {"id": "u-admin", "email": "admin@acme.com", "full_name": "Admin", "role": "admin", "company_id": CO, "is_active": True},
        {"id": "u-rec", "email": "rec@acme.com", "full_name": "Recruiter", "role": "recruiter", "company_id": CO, "is_active": True},
        {"id": "u-hr", "email": "hr@acme.com", "full_name": "HR", "role": "hr_admin", "company_id": CO, "is_active": True},
        {"id": "u-int", "email": "int@acme.com", "full_name": "Interviewer", "role": "interviewer", "company_id": CO, "is_active": True},
        {"id": "u-mgr", "email": "mgr@acme.com", "full_name": "Manager", "role": "hiring_manager", "company_id": CO, "is_active": True},
        {"id": "u-mgr-all", "email": "mgrall@acme2.com", "full_name": "Manager All", "role": "hiring_manager", "company_id": "acme2", "is_active": True},
    ])


def _auth_header(user_id: str, role: str, company_id: str = CO) -> dict:
    tok = create_access_token(subject=user_id, extra_claims={"role": role, "company_id": company_id})
    return {"Authorization": f"Bearer {tok}"}


async def test_interviewer_and_hiring_manager_see_only_own_interviews(fake_db):
    _seed_roles_and_users(fake_db)
    fake_db[INTERVIEWS_COLLECTION].docs = [
        _base_interview("iv-primary", interviewer_id="u-int", interviewer_name="Interviewer"),
        _base_interview(
            "iv-panel",
            interviewer_id="u-other",
            interviewers=[{"interviewer_id": "u-int", "interviewer_name": "Interviewer"}],
        ),
        _base_interview(
            "iv-mgr",
            interviewer_id="u-other",
            interviewers=[{"evaluator_user_id": "u-mgr", "interviewer_name": "Manager"}],
        ),
        _base_interview("iv-other", interviewer_id="u-other", interviewers=[]),
        _base_interview("iv-acme2-a", company_id="acme2", interviewer_id="u-other"),
        _base_interview("iv-acme2-b", company_id="acme2", interviewer_id="u-mgr-all"),
    ]

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        # Interviewer sees only iv-primary and iv-panel
        r_int = await client.get("/api/v1/interviews?limit=50", headers=_auth_header("u-int", "interviewer"))
        assert r_int.status_code == 200
        assert {i["id"] for i in r_int.json()["data"]["interviews"]} == {"iv-primary", "iv-panel"}

        # Interviewer cannot bypass by passing another interviewer_id query param
        r_int_bypass = await client.get(
            "/api/v1/interviews?interviewer_id=u-other&limit=50",
            headers=_auth_header("u-int", "interviewer"),
        )
        assert r_int_bypass.status_code == 200
        assert {i["id"] for i in r_int_bypass.json()["data"]["interviews"]} == {"iv-panel"}

        # Hiring manager without interviews:edit sees only iv-mgr
        r_mgr = await client.get("/api/v1/interviews?limit=50", headers=_auth_header("u-mgr", "hiring_manager"))
        assert r_mgr.status_code == 200
        assert {i["id"] for i in r_mgr.json()["data"]["interviews"]} == {"iv-mgr"}

        # Dashboard upcoming interviews summary is also scoped
        r_dash_int = await client.get("/api/v1/dashboard/upcoming-interviews", headers=_auth_header("u-int", "interviewer"))
        assert r_dash_int.status_code == 200
        assert {i["id"] for i in r_dash_int.json()["data"]["upcomingInterviews"]} == {"iv-primary", "iv-panel"}

        r_dash_mgr = await client.get("/api/v1/dashboard/upcoming-interviews", headers=_auth_header("u-mgr", "hiring_manager"))
        assert r_dash_mgr.status_code == 200
        assert {i["id"] for i in r_dash_mgr.json()["data"]["upcomingInterviews"]} == {"iv-mgr"}

        # Admin, HR admin, Recruiter still see all 4 interviews
        for uid, role in (("u-admin", "admin"), ("u-rec", "recruiter"), ("u-hr", "hr_admin")):
            r_staff = await client.get("/api/v1/interviews?limit=50", headers=_auth_header(uid, role))
            assert r_staff.status_code == 200
            assert {i["id"] for i in r_staff.json()["data"]["interviews"]} == {
                "iv-primary", "iv-panel", "iv-mgr", "iv-other"
            }

        # Recruiter sees all 4 in upcoming-interviews summary
        r_dash_rec = await client.get("/api/v1/dashboard/upcoming-interviews", headers=_auth_header("u-rec", "recruiter"))
        assert r_dash_rec.status_code == 200
        assert len(r_dash_rec.json()["data"]["upcomingInterviews"]) == 4

        # Hiring manager WITH interviews:edit sees all interviews in their company
        r_mgr_all = await client.get(
            "/api/v1/interviews?limit=50",
            headers=_auth_header("u-mgr-all", "hiring_manager", company_id="acme2"),
        )
        assert r_mgr_all.status_code == 200
        assert {i["id"] for i in r_mgr_all.json()["data"]["interviews"]} == {"iv-acme2-a", "iv-acme2-b"}
