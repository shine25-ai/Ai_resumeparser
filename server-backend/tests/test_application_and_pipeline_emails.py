"""Tests for application submit emails and pipeline stage move notifications/emails (Task 6)."""

from datetime import timedelta
from typing import Any, cast

import pytest
from fastapi import BackgroundTasks

from app.core.tenant import ScopedDatabase, company_scope
from app.services import mailer
from app.services.application_service import ApplicationService
from app.services.pipeline_service import PipelineService
from app.utils.constants import (
    JOB_APPLICATIONS_COLLECTION,
    JOB_OPENINGS_COLLECTION,
    NOTIFICATIONS_COLLECTION,
    RESUMES_COLLECTION,
)
from app.utils.helpers import utc_now
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio

CO = "acme"


def _seed_smtp(raw: FakeDatabase, company_id: str = CO) -> None:
    raw["settings"].docs.append({
        "type": "email_config",
        "company_id": company_id,
        "smtp_server": "smtp.example.com",
        "smtp_port": 587,
        "smtp_username": "mailer@acme.com",
        "smtp_password": "",
        "sender_name": "Acme Hiring",
        "sender_email": "hiring@acme.com",
        "use_tls": True,
        "use_ssl": False,
    })


def _seed_draft_and_resume(raw: FakeDatabase, opening_id: str, email: str, draft_id: str = "draft-1") -> None:
    now = utc_now()
    raw["application_drafts"].docs.append({
        "id": draft_id,
        "company_id": CO,
        "opening_id": opening_id,
        "email": email,
        "file_path": "",
        "filename": "cv.pdf",
        "content_type": "application/pdf",
        "file_hash": "hash-123",
        "size": 100,
        "extracted": {},
        "confidence": {},
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(days=2)).isoformat(),
    })
    raw[RESUMES_COLLECTION].docs.append({
        "id": "res-1",
        "company_id": CO,
        "file_hash": "hash-123",
        "candidate_id": "CND0001",
        "original_filename": "cv.pdf",
        "parsed_data": {"full_name": "Priya Sharma", "email": email},
    })


def _submit_body(draft_id: str = "draft-1") -> dict:
    return {
        "draft_id": draft_id,
        "consent": True,
        "form": {
            "personal": {"full_name": "Priya Sharma", "phone": "9876543210", "location": "Bengaluru"},
            "notice_period": "30 Days",
            "expected_ctc": 1500000,
        },
    }


async def test_application_submit_emails_notify_list_and_candidate_confirmation(monkeypatch):
    sent_calls = []

    def fake_deliver(config, msg):
        sent_calls.append({"to": msg["To"], "subject": msg["Subject"], "html": msg.get_body(preferencelist=("html",)).get_content()})

    monkeypatch.setattr(mailer, "_deliver_smtp", fake_deliver)

    raw = FakeDatabase()
    _seed_smtp(raw)
    _seed_draft_and_resume(raw, "job-1", "priya@example.com")
    db = ScopedDatabase(cast(Any, raw))
    svc = ApplicationService(cast(Any, db), resume_service=object())

    opening = {
        "id": "job-1",
        "company_id": CO,
        "title": "Backend Engineer",
        "notify_emails": ["hr@acme.com", "lead@acme.com"],
        "send_candidate_confirmation": True,
    }
    company = {"id": CO, "name": "Acme"}

    with company_scope(CO):
        res = await svc.submit(opening, company, "priya@example.com", _submit_body(), BackgroundTasks())

    assert res["application_id"]
    recipients = [c["to"] for c in sent_calls]
    assert recipients == ["hr@acme.com", "lead@acme.com", "priya@example.com"]


async def test_application_submit_skips_confirmation_when_false_and_survives_smtp_failure(monkeypatch):
    def broken_deliver(config, msg):
        raise RuntimeError("SMTP connection failed")

    monkeypatch.setattr(mailer, "_deliver_smtp", broken_deliver)

    raw = FakeDatabase()
    _seed_smtp(raw)
    _seed_draft_and_resume(raw, "job-1", "priya@example.com", draft_id="draft-fail")
    db = ScopedDatabase(cast(Any, raw))
    svc = ApplicationService(cast(Any, db), resume_service=object())

    opening = {
        "id": "job-1",
        "company_id": CO,
        "title": "Backend Engineer",
        "notify_emails": ["hr@acme.com"],
        "send_candidate_confirmation": False,
    }
    company = {"id": CO, "name": "Acme"}

    with company_scope(CO):
        res = await svc.submit(opening, company, "priya@example.com", _submit_body("draft-fail"), BackgroundTasks())
    assert res["application_id"]

    # Also verify send_candidate_confirmation=False sends only to notify_emails when SMTP works
    sent = []
    monkeypatch.setattr(mailer, "_deliver_smtp", lambda cfg, msg: sent.append(msg["To"]))
    _seed_draft_and_resume(raw, "job-2", "other@example.com", draft_id="draft-2")
    with company_scope(CO):
        await svc.submit(
            {**opening, "id": "job-2"},
            company,
            "other@example.com",
            _submit_body("draft-2"),
            BackgroundTasks(),
        )
    assert sent == ["hr@acme.com"]


async def test_application_submit_skips_silently_without_smtp_config(monkeypatch):
    called = []
    monkeypatch.setattr(mailer, "_deliver_smtp", lambda cfg, msg: called.append(msg["To"]))

    raw = FakeDatabase()
    _seed_draft_and_resume(raw, "job-1", "priya@example.com")
    db = ScopedDatabase(cast(Any, raw))
    svc = ApplicationService(cast(Any, db), resume_service=object())

    with company_scope(CO):
        res = await svc.submit(
            {"id": "job-1", "company_id": CO, "title": "Eng", "notify_emails": ["hr@acme.com"], "send_candidate_confirmation": True},
            {"id": CO, "name": "Acme"},
            "priya@example.com",
            _submit_body(),
            BackgroundTasks(),
        )
    assert res["application_id"]
    assert called == []


async def test_pipeline_stage_move_notifies_recruiter_and_emails_using_template(monkeypatch):
    sent_calls = []

    def fake_deliver(config, msg):
        sent_calls.append({
            "to": msg["To"],
            "subject": msg["Subject"],
            "html": msg.get_body(preferencelist=("html",)).get_content(),
        })

    monkeypatch.setattr(mailer, "_deliver_smtp", fake_deliver)

    raw = FakeDatabase()
    _seed_smtp(raw)
    raw[JOB_OPENINGS_COLLECTION].docs.append({
        "id": "job-1",
        "company_id": CO,
        "title": "Backend Engineer",
        "created_by": {"id": "u-rec", "name": "Ravi"},
        "hiring_manager": {"id": "u-mgr", "name": "Maya"},
    })
    raw[JOB_APPLICATIONS_COLLECTION].docs.append({
        "id": "app-1",
        "company_id": CO,
        "opening_id": "job-1",
        "opening_title": "Backend Engineer",
        "applicant_email": "priya@example.com",
        "candidate_name": "Priya Sharma",
        "stage_id": "applied",
        "stage": "APPLIED",
    })
    raw["mail_templates"].docs.extend([
        {
            "id": "tpl-rej",
            "company_id": CO,
            "name": "Rejection Letter",
            "subject": "Update for {{job_title}}",
            "body": "<p>Dear {{candidate_name}}, thank you for applying to {{job_title}}.</p>",
        },
        {
            "id": "tpl-off",
            "company_id": CO,
            "name": "Offer Letter",
            "subject": "Offer for {{job_title}}",
            "body": "<p>Congrats {{candidate_name}} on {{stage_name}}!</p>",
        },
    ])

    db = ScopedDatabase(cast(Any, raw))
    svc = PipelineService(cast(Any, db))
    actor = {"id": "u-admin", "full_name": "Admin"}

    with company_scope(CO):
        # 1. Move to screening -> notifies recruiter & hiring manager, sends NO candidate email
        await svc.move_candidate_stage(actor, "app-1", "screening")
        assert len(sent_calls) == 0
        notes = [n for n in raw[NOTIFICATIONS_COLLECTION].docs if n["title"] == "Candidate moved to Screening"]
        assert sorted(n["user_id"] for n in notes) == ["u-mgr", "u-rec"]

        # 2. Move to rejected -> notifies + sends Rejection template
        await svc.move_candidate_stage(actor, "app-1", "rejected", reason="Role filled")
        assert len(sent_calls) == 1
        assert sent_calls[0]["to"] == "priya@example.com"
        assert sent_calls[0]["subject"] == "Update for Backend Engineer"
        assert "Priya Sharma" in sent_calls[0]["html"]

        # 3. Re-open to screening -> shortlisted -> interview -> selected -> sends Offer/Selected template
        await svc.move_candidate_stage(actor, "app-1", "screening")
        await svc.move_candidate_stage(actor, "app-1", "shortlisted")
        await svc.move_candidate_stage(actor, "app-1", "interview")
        await svc.move_candidate_stage(actor, "app-1", "selected")
        assert len(sent_calls) == 2
        assert sent_calls[1]["subject"] == "Offer for Backend Engineer"

        # 4. Move to hired when SMTP fails -> move still succeeds
        monkeypatch.setattr(mailer, "_deliver_smtp", lambda cfg, msg: (_ for _ in ()).throw(RuntimeError("SMTP down")))
        updated = await svc.move_candidate_stage(actor, "app-1", "hired")
        assert updated["stage_id"] == "hired"
