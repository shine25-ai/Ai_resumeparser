"""Tests for CustomReportService: tenant isolation, dimensions/metrics/filters, and saved reports CRUD."""

from datetime import datetime, timedelta, timezone
from typing import Any, cast

import pytest

from app.core.database import db_manager
from app.core.exceptions import BadRequestError, NotFoundError
from app.core.tenant import ScopedDatabase, TenantScopeError, company_scope
from app.services.custom_report_service import SAVED_REPORTS_COLLECTION, CustomReportService
from app.utils.constants import (
    INTERVIEWS_COLLECTION,
    JOB_APPLICATIONS_COLLECTION,
    JOB_OPENINGS_COLLECTION,
)
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio


@pytest.fixture
def fake_db(monkeypatch):
    fdb = FakeDatabase()
    monkeypatch.setattr(db_manager, "db", fdb)
    monkeypatch.setattr(db_manager, "get_raw_db", lambda: fdb)
    monkeypatch.setattr(db_manager, "get_db", lambda: ScopedDatabase(cast(Any, fdb)))
    return fdb


def _seed_data(fdb: FakeDatabase):
    now = datetime.now(timezone.utc)
    t_10d = (now - timedelta(days=10)).isoformat()
    t_5d = (now - timedelta(days=5)).isoformat()
    t_2d = (now - timedelta(days=2)).isoformat()

    fdb[JOB_OPENINGS_COLLECTION].docs = [
        {
            "id": "job-1",
            "company_id": "comp-a",
            "title": "Backend Engineer",
            "department": "Engineering",
            "created_by": {"id": "rec-1", "name": "Alice"},
        },
        {
            "id": "job-2",
            "company_id": "comp-a",
            "title": "Account Executive",
            "department": "Sales",
            "created_by": {"id": "rec-2", "name": "Bob"},
        },
        {
            "id": "job-b1",
            "company_id": "comp-b",
            "title": "Other Co Role",
            "department": "Executive",
            "created_by": {"id": "rec-b", "name": "Eve"},
        },
    ]

    fdb[JOB_APPLICATIONS_COLLECTION].docs = [
        {
            "id": "app-1",
            "company_id": "comp-a",
            "opening_id": "job-1",
            "candidate_id": "cand-1",
            "submitted_at": t_10d,
            "heard_from": "LinkedIn",
            "stage_id": "hired",
            "stage_name": "Hired",
            "hired_at": t_2d,
        },
        {
            "id": "app-2",
            "company_id": "comp-a",
            "opening_id": "job-1",
            "candidate_id": "cand-2",
            "submitted_at": t_5d,
            "heard_from": "LinkedIn",
            "stage_id": "interview",
            "stage_name": "Interviewing",
        },
        {
            "id": "app-3",
            "company_id": "comp-a",
            "opening_id": "job-2",
            "candidate_id": "cand-3",
            "submitted_at": t_5d,
            "heard_from": "Referral",
            "stage_id": "screening",
            "stage_name": "Screening",
        },
        # Company B must stay isolated
        {
            "id": "app-b1",
            "company_id": "comp-b",
            "opening_id": "job-b1",
            "candidate_id": "cand-b1",
            "submitted_at": t_5d,
            "heard_from": "Glassdoor",
            "stage_id": "hired",
            "stage_name": "Hired",
            "hired_at": t_2d,
        },
    ]

    fdb[INTERVIEWS_COLLECTION].docs = [
        {
            "id": "int-1",
            "company_id": "comp-a",
            "candidate_id": "cand-1",
            "job_id": "job-1",
            "status": "COMPLETED",
            "scheduled_date": t_5d[:10],
        },
        {
            "id": "int-2",
            "company_id": "comp-a",
            "candidate_id": "cand-2",
            "job_id": "job-1",
            "status": "CANCELLED",
            "scheduled_date": t_2d[:10],
        },
        {
            "id": "int-3",
            "company_id": "comp-a",
            "candidate_id": "cand-3",
            "job_id": "job-2",
            "status": "SCHEDULED",
            "scheduled_date": t_2d[:10],
        },
        {
            "id": "int-b1",
            "company_id": "comp-b",
            "candidate_id": "cand-b1",
            "job_id": "job-b1",
            "status": "COMPLETED",
            "scheduled_date": t_2d[:10],
        },
    ]


async def test_custom_report_dimensions_metrics_and_tenant_isolation(fake_db):
    _seed_data(fake_db)
    svc = CustomReportService()
    d_from = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%d")
    d_to = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    with company_scope("comp-a"):
        by_source = await svc.run_custom_report(
            dimension="source", metric="applications", date_from=d_from, date_to=d_to
        )
        assert by_source["rows"] == [
            {"label": "LinkedIn", "value": 2},
            {"label": "Referral", "value": 1},
        ]
        assert by_source["total"] == 3

        by_dept_hires = await svc.run_custom_report(
            dimension="department", metric="hires", date_from=d_from, date_to=d_to
        )
        assert by_dept_hires["rows"] == [{"label": "Engineering", "value": 1}]

        by_recruiter_int = await svc.run_custom_report(
            dimension="recruiter", metric="interviews", date_from=d_from, date_to=d_to
        )
        assert by_recruiter_int["rows"] == [
            {"label": "Alice", "value": 1},
            {"label": "Bob", "value": 1},
        ]

        filtered = await svc.run_custom_report(
            dimension="stage",
            metric="applications",
            date_from=d_from,
            date_to=d_to,
            filters={"department": "Sales"},
        )
        assert filtered["rows"] == [{"label": "Screening", "value": 1}]

        by_month = await svc.run_custom_report(
            dimension="month", metric="applications", date_from=d_from, date_to=d_to
        )
        assert sum(r["value"] for r in by_month["rows"]) == 3


async def test_custom_report_rejects_invalid_dates_and_missing_company(fake_db):
    _seed_data(fake_db)
    svc = CustomReportService()

    with company_scope("comp-a"):
        with pytest.raises(BadRequestError):
            await svc.run_custom_report(
                dimension="stage", metric="applications", date_from="2026-11-20", date_to="2026-11-10"
            )

    with pytest.raises(TenantScopeError):
        await svc.run_custom_report(dimension="stage", metric="applications")


async def test_saved_reports_crud_isolated_per_company(fake_db):
    svc = CustomReportService()
    actor_a = {"id": "u-a", "full_name": "Alice"}
    actor_b = {"id": "u-b", "full_name": "Eve"}

    with pytest.raises(TenantScopeError):
        await svc.list_saved_reports()

    with company_scope("comp-a"):
        created_a = await svc.create_saved_report(
            name="Source breakdown",
            config={"dimension": "source", "metric": "applications"},
            actor=actor_a,
        )
        assert created_a["company_id"] == "comp-a"
        assert created_a["name"] == "Source breakdown"
        assert created_a["created_by"] == {"id": "u-a", "name": "Alice"}

    with company_scope("comp-b"):
        created_b = await svc.create_saved_report(
            name="Comp B only",
            config={"dimension": "department", "metric": "hires"},
            actor=actor_b,
        )
        list_b = await svc.list_saved_reports()
        assert [r["name"] for r in list_b] == ["Comp B only"]
        # Company B cannot delete Company A's saved report
        with pytest.raises(NotFoundError):
            await svc.delete_saved_report(created_a["id"])

    with company_scope("comp-a"):
        list_a = await svc.list_saved_reports()
        assert [r["name"] for r in list_a] == ["Source breakdown"]
        res = await svc.delete_saved_report(created_a["id"])
        assert res == {"deleted": True}
        assert await svc.list_saved_reports() == []
        assert len(fake_db[SAVED_REPORTS_COLLECTION].docs) == 1
        assert fake_db[SAVED_REPORTS_COLLECTION].docs[0]["id"] == created_b["id"]
