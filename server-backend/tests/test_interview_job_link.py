"""Scheduling an interview for a job opening puts the candidate on that job's pipeline."""

from datetime import datetime, timedelta, timezone
from typing import Any, cast

import pytest

from app.core.database import db_manager
from app.core.tenant import ScopedDatabase, company_scope
from app.repositories.interview_repository import InterviewRepository
from app.schemas.interview import InterviewCreateRequest
from app.services.interview_service import InterviewService
from app.utils.constants import INTERVIEWS_COLLECTION, JOB_APPLICATIONS_COLLECTION, JOB_OPENINGS_COLLECTION, RESUMES_COLLECTION
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio

CO = "acme"


@pytest.fixture
def fake_db(monkeypatch):
    fdb = FakeDatabase()
    monkeypatch.setattr(db_manager, "db", fdb)
    monkeypatch.setattr(db_manager, "get_raw_db", lambda: fdb)
    monkeypatch.setattr(db_manager, "get_db", lambda: ScopedDatabase(cast(Any, fdb)))
    fdb[JOB_OPENINGS_COLLECTION].docs = [
        {"id": "job-1", "company_id": CO, "company_name": "Acme", "title": "Backend Engineer", "status": "OPEN"},
    ]
    fdb[RESUMES_COLLECTION].docs = [
        {"id": "res-1", "company_id": CO, "candidate_ref": "cand-1", "upload_date": "2026-11-30T10:00:00+00:00"},
    ]
    return fdb


def _payload(**extra) -> InterviewCreateRequest:
    day = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%d")
    data = {
        "candidate_id": "cand-1",
        "candidate_name": "Aditya Varma",
        "candidate_email": "aditya@example.com",
        "job_title": "Backend Engineer",
        "round_number": 1,
        "scheduled_date": day,
        "scheduled_time": "10:00",
        "interviewer_name": "Diya Das",
    }
    data.update(extra)
    return InterviewCreateRequest(**data)


def _stored(fake_db, interview_id: str) -> dict:
    return next(d for d in fake_db[INTERVIEWS_COLLECTION].docs if d["id"] == interview_id)


def _service(fake_db) -> InterviewService:
    return InterviewService(InterviewRepository(cast(Any, ScopedDatabase(cast(Any, fake_db)))))


async def test_uploaded_candidate_gets_an_application_at_interviewing(fake_db):
    with company_scope(CO):
        created = await _service(fake_db).create_interview(_payload(job_id="job-1"), created_by="u-recruiter")

    apps = fake_db[JOB_APPLICATIONS_COLLECTION].docs
    assert len(apps) == 1
    app = apps[0]
    assert app["opening_id"] == "job-1" and app["candidate_id"] == "cand-1" and app["resume_id"] == "res-1"
    assert app["stage_id"] == "interview" and app["company_id"] == CO
    assert _stored(fake_db, created.id)["application_id"] == app["id"]


async def test_second_round_reuses_the_application(fake_db):
    svc = _service(fake_db)
    with company_scope(CO):
        first = await svc.create_interview(_payload(job_id="job-1"))
        _stored(fake_db, first.id)["status"] = "COMPLETED"
        await svc.create_interview(_payload(job_id="job-1", round_number=2, scheduled_time="15:00"))
    assert len(fake_db[JOB_APPLICATIONS_COLLECTION].docs) == 1


async def test_existing_application_is_linked_not_duplicated(fake_db):
    fake_db[JOB_APPLICATIONS_COLLECTION].docs = [
        {"id": "app-9", "company_id": CO, "opening_id": "job-1", "candidate_id": "cand-1", "stage_id": "shortlisted"},
    ]
    with company_scope(CO):
        created = await _service(fake_db).create_interview(_payload(job_id="job-1"))
    assert len(fake_db[JOB_APPLICATIONS_COLLECTION].docs) == 1
    assert fake_db[JOB_APPLICATIONS_COLLECTION].docs[0]["stage_id"] == "shortlisted"
    assert _stored(fake_db, created.id)["application_id"] == "app-9"


async def test_no_job_or_unknown_job_adds_nothing(fake_db):
    svc = _service(fake_db)
    with company_scope(CO):
        await svc.create_interview(_payload())
        await svc.create_interview(_payload(job_id="job-missing", candidate_id="cand-2", candidate_name="Neha Joshi", scheduled_time="12:00"))
    assert fake_db[JOB_APPLICATIONS_COLLECTION].docs == []


async def test_other_company_job_is_not_used(fake_db):
    fake_db[JOB_OPENINGS_COLLECTION].docs.append({"id": "job-x", "company_id": "other", "title": "Other Co Job", "status": "OPEN"})
    with company_scope(CO):
        await _service(fake_db).create_interview(_payload(job_id="job-x"))
    assert fake_db[JOB_APPLICATIONS_COLLECTION].docs == []
