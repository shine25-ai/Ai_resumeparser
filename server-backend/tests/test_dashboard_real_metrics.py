"""Tests for real dashboard funnel & time-to-hire (Task 1) and public candidate status tracking (Task 2)."""

from datetime import datetime, timedelta, timezone
from typing import Any, cast

import pytest

from app.core.database import db_manager
from app.core.tenant import ScopedDatabase, company_scope
from app.services.analytics_service import AnalyticsService
from app.services.ats_operations_service import AtsOperationsService
from app.utils.constants import (
    COMPANIES_COLLECTION,
    INTERVIEWS_COLLECTION,
    JOB_APPLICATIONS_COLLECTION,
    RESUMES_COLLECTION,
)
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio


@pytest.fixture
def fake_db(monkeypatch):
    fdb = FakeDatabase()
    monkeypatch.setattr(db_manager, "db", fdb)
    monkeypatch.setattr(db_manager, "get_raw_db", lambda: fdb)
    monkeypatch.setattr(db_manager, "get_db", lambda: ScopedDatabase(cast(Any, fdb)))
    AnalyticsService.invalidate_cache()
    return fdb


async def test_company_dashboard_real_funnel_and_time_to_hire(fake_db):
    now = datetime.now(timezone.utc)
    t_10d = (now - timedelta(days=10)).isoformat()
    t_5d = (now - timedelta(days=5)).isoformat()
    t_2d = (now - timedelta(days=2)).isoformat()
    t_45d = (now - timedelta(days=45)).isoformat()
    t_40d = (now - timedelta(days=40)).isoformat()
    t_36d = (now - timedelta(days=36)).isoformat()

    fake_db[JOB_APPLICATIONS_COLLECTION].docs = [
        {"id": "a1", "company_id": "comp-a", "submitted_at": t_5d, "stage_id": "applied"},
        {"id": "a2", "company_id": "comp-a", "submitted_at": t_5d},  # missing stage_id -> counts as applied
        {"id": "a3", "company_id": "comp-a", "submitted_at": t_5d, "stage_id": "screening"},
        {"id": "a4", "company_id": "comp-a", "submitted_at": t_5d, "stage_id": "shortlisted"},
        {"id": "a5", "company_id": "comp-a", "submitted_at": t_5d, "stage_id": "interview"},
        {"id": "a6", "company_id": "comp-a", "submitted_at": t_5d, "stage_id": "selected"},
        {"id": "a7", "company_id": "comp-a", "submitted_at": t_10d, "stage_id": "hired", "hired_at": t_2d},
        {"id": "a8", "company_id": "comp-a", "submitted_at": t_5d, "stage_id": "rejected"},
        # Outside 30d window (previous window hire: 4.0 days)
        {"id": "a-prev", "company_id": "comp-a", "submitted_at": t_40d, "stage_id": "hired", "hired_at": t_36d},
        # Older application outside both windows
        {"id": "a-old", "company_id": "comp-a", "submitted_at": t_45d, "stage_id": "shortlisted"},
        # Different tenant must be isolated
        {"id": "b1", "company_id": "comp-b", "submitted_at": t_5d, "stage_id": "hired", "hired_at": t_2d},
    ]

    svc = AnalyticsService()
    with company_scope("comp-a"):
        dash = await svc.get_company_dashboard(days=30)

    funnel = {step["stage"]: step for step in dash["funnel"]}
    assert funnel["Applications"]["count"] == 8
    assert funnel["Applications"]["percentage"] == 100.0
    assert funnel["Screened"]["count"] == 5
    assert funnel["Screened"]["percentage"] == 62.5
    assert funnel["Shortlisted"]["count"] == 4
    assert funnel["Shortlisted"]["percentage"] == 50.0
    assert funnel["Interviewed"]["count"] == 3
    assert funnel["Interviewed"]["percentage"] == 37.5
    assert funnel["Selected"]["count"] == 2
    assert funnel["Selected"]["percentage"] == 25.0

    # Time to hire: current = 8.0 days (t_10d -> t_2d), previous = 4.0 days (t_40d -> t_36d) => +100.0%
    tth = dash["kpis"]["avg_time_to_hire"]
    assert tth["value_days"] == 8.0
    assert tth["median_days"] == 8.0
    assert tth["change_pct"] == 100.0


async def test_company_dashboard_no_previous_data_or_empty_returns_zero_not_fallbacks(fake_db):
    now = datetime.now(timezone.utc)
    t_5d = (now - timedelta(days=5)).isoformat()
    t_2d = (now - timedelta(days=2)).isoformat()

    # Case 1: Hired in current window, no previous hires -> change_pct must be 0.0 (never -18.2)
    fake_db[JOB_APPLICATIONS_COLLECTION].docs = [
        {"id": "a1", "company_id": "comp-x", "submitted_at": t_5d, "stage_id": "hired", "hired_at": t_2d},
    ]
    svc = AnalyticsService()
    with company_scope("comp-x"):
        dash_x = await svc.get_company_dashboard(days=30)
    assert dash_x["kpis"]["avg_time_to_hire"]["value_days"] == 3.0
    assert dash_x["kpis"]["avg_time_to_hire"]["change_pct"] == 0.0

    # Case 2: Selected/hired without hired_at -> 0.0 days (never 24.0 / 22.0 fallback)
    fake_db[JOB_APPLICATIONS_COLLECTION].docs = [
        {"id": "a2", "company_id": "comp-y", "submitted_at": t_5d, "stage_id": "selected"},
    ]
    with company_scope("comp-y"):
        dash_y = await svc.get_company_dashboard(days=30)
    assert dash_y["kpis"]["hires"]["value"] == 1
    assert dash_y["kpis"]["avg_time_to_hire"]["value_days"] == 0.0
    assert dash_y["kpis"]["avg_time_to_hire"]["median_days"] == 0.0
    assert dash_y["kpis"]["avg_time_to_hire"]["change_pct"] == 0.0

    # Case 3: Completely empty company
    with company_scope("comp-empty"):
        dash_e = await svc.get_company_dashboard(days=30)
    assert all(step["count"] == 0 and step["percentage"] == 0.0 for step in dash_e["funnel"])
    assert dash_e["kpis"]["avg_time_to_hire"] == {"value_days": 0.0, "median_days": 0.0, "change_pct": 0.0}


async def test_super_admin_dashboard_real_funnel_and_active_companies_change(fake_db):
    now = datetime.now(timezone.utc)
    t_40d = (now - timedelta(days=40)).isoformat()
    t_5d = (now - timedelta(days=5)).isoformat()

    fake_db[COMPANIES_COLLECTION].docs = [
        {"id": "c1", "name": "C1", "is_active": True, "created_at": t_40d},
        {"id": "c2", "name": "C2", "is_active": True, "created_at": t_5d},
    ]
    fake_db[JOB_APPLICATIONS_COLLECTION].docs = [
        {"id": "a1", "company_id": "c1", "submitted_at": t_5d, "stage_id": "screening"},
        {"id": "a2", "company_id": "c2", "submitted_at": t_5d, "stage_id": "hired"},
        {"id": "a3", "company_id": "c2", "submitted_at": t_5d, "stage_id": "rejected"},
    ]

    dash = await AnalyticsService().get_super_admin_dashboard(days=30)
    assert dash["kpis"]["active_companies"]["value"] == 2
    assert dash["kpis"]["active_companies"]["change_pct"] == 100.0  # 1 -> 2 is +100%

    funnel = {step["stage"]: step for step in dash["funnel"]}
    assert funnel["Applications"]["count"] == 3
    assert funnel["Screened"]["count"] == 2
    assert funnel["Shortlisted"]["count"] == 1
    assert funnel["Interviewed"]["count"] == 1
    assert funnel["Selected"]["count"] == 1


async def test_public_tracking_name_priority_and_application_stage(fake_db):
    svc = AtsOperationsService()
    token_full = "tok-full-1234567890"
    token_name = "tok-name-1234567890"
    token_cand_ref = "tok-cref-1234567890"
    token_fallback = "tok-fall-1234567890"

    fake_db[RESUMES_COLLECTION].docs = [
        {
            "id": "r1",
            "company_id": "comp-a",
            "tracking_token": token_full,
            "candidate_name": "Fallback Name",
            "parsed_data": {"full_name": "Priya Sharma", "name": "Old Name", "current_role": "Engineer"},
            "manual_stage": "Screening",
            "upload_date": "2026-11-01T10:00:00+00:00",
        },
        {
            "id": "r2",
            "company_id": "comp-a",
            "tracking_token": token_name,
            "candidate_name": "Fallback Two",
            "parsed_data": {"name": "Aarav Patel"},
            "upload_date": "2026-11-02T10:00:00+00:00",
        },
        {
            "id": "r3",
            "company_id": "comp-a",
            "candidate_ref": "cand-3",
            "tracking_token": token_cand_ref,
            "candidate_name": "Meera Nair",
            "parsed_data": {},
            "upload_date": "2026-11-03T10:00:00+00:00",
        },
        {
            "id": "r4",
            "company_id": "comp-a",
            "tracking_token": token_fallback,
            "candidate_name": "Vikram Rao",
            "parsed_data": {},
            "manual_stage": "Offer",
            "upload_date": "2026-11-04T10:00:00+00:00",
        },
    ]

    fake_db[JOB_APPLICATIONS_COLLECTION].docs = [
        {
            "id": "app-old",
            "company_id": "comp-a",
            "resume_id": "r1",
            "stage_id": "applied",
            "stage_name": "Applied",
            "submitted_at": "2026-11-01T12:00:00+00:00",
        },
        {
            "id": "app-new",
            "company_id": "comp-a",
            "resume_id": "r1",
            "stage_id": "interview",
            "stage_name": "Interviewing",
            "submitted_at": "2026-11-05T12:00:00+00:00",
        },
        {
            "id": "app-r2",
            "company_id": "comp-a",
            "resume_id": "r2",
            "stage_id": "shortlisted",  # no stage_name -> label from stage_id
            "submitted_at": "2026-11-06T12:00:00+00:00",
        },
        {
            "id": "app-r3",
            "company_id": "comp-a",
            "candidate_id": "cand-3",  # linked via candidate_ref
            "stage_id": "interview",   # no stage_name -> "Interviewing"
            "submitted_at": "2026-11-07T12:00:00+00:00",
        },
    ]
    fake_db[INTERVIEWS_COLLECTION].docs = []

    res1 = await svc.get_public_tracking_status(token_full)
    assert res1 is not None
    assert res1["candidate_first_name"] == "Priya"
    assert res1["current_stage"] == "Interviewing"

    res2 = await svc.get_public_tracking_status(token_name)
    assert res2 is not None
    assert res2["candidate_first_name"] == "Aarav"
    assert res2["current_stage"] == "Shortlisted"

    res3 = await svc.get_public_tracking_status(token_cand_ref)
    assert res3 is not None
    assert res3["candidate_first_name"] == "Meera"
    assert res3["current_stage"] == "Interviewing"

    # No application -> falls back to manual_stage
    res4 = await svc.get_public_tracking_status(token_fallback)
    assert res4 is not None
    assert res4["candidate_first_name"] == "Vikram"
    assert res4["current_stage"] == "Offer"
