"""
Tests for Item 4 (Shared API Contracts 1-5) and Item 5 (/ats/* company scoping & tracking link):
- Contract 1: GET /api/v1/candidates row enrichment (ai_score, interview_status, category, uploaded_by_name, resume_url)
- Contract 2: GET /api/v1/candidates/{id} (projects, ai_insights, category)
- Contract 3: GET /api/v1/analytics/reports (experience_distribution, interview_success_rate, all_time)
- Contract 4: GET /api/v1/dashboard/distributions company isolation
- Contract 5: POST /api/v1/companies (admin_phone + extra_admins)
- Item 5: /ats/* tenant isolation & POST /api/v1/ats/candidates/{id}/tracking-link
"""

import pytest

from app.core.exceptions import ConflictError, NotFoundError
from app.core.file_access import FILE_LINK_PATH, raw_url
from app.core.tenant import ScopedDatabase, company_scope
from app.models.candidate import CandidateDocument, CandidateFileDocument
from app.models.company import DEFAULT_COMPANY_ID, default_company_doc
from app.repositories.company_repository import CompanyRepository
from app.repositories.resume_repository import ResumeRepository
from app.services.analytics_service import AnalyticsService
from app.services.ats_operations_service import AtsOperationsService
from app.services.candidate_service import CandidateService
from app.services.dashboard_service import DashboardService
from app.services.job_opening_service import JobOpeningService
from tests.fake_mongo import FakeDatabase


# ── Contracts 1 & 2: Candidate List + Candidate 360 ─────────────────────────


@pytest.mark.asyncio
async def test_candidate_list_and_360_api_contract_fields():
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    bucket_s3 = raw_url("resumes/alice_cv.pdf")

    with company_scope("comp_1"):
        await db["candidates"].insert_one(
            CandidateDocument(
                id="c_1",
                company_id="comp_1",
                full_name="Alice Dev",
                email="alice@dev.io",
                normalized_email="alice@dev.io",
                candidate_id_display="CND0001",
            ).to_dict()
        )
        await db["candidates"].insert_one(
            CandidateDocument(
                id="c_empty",
                company_id="comp_1",
                full_name="Empty Cand",
                email="empty@dev.io",
                normalized_email="empty@dev.io",
            ).to_dict()
        )
        await db["candidate_documents"].insert_one(
            CandidateFileDocument(
                id="r_1",
                company_id="comp_1",
                candidate_id="c_1",
                original_filename="alice_cv.pdf",
                filename="alice_cv.pdf",
                s3_url=bucket_s3,
                parsed_data={
                    "projects": [
                        {
                            "name": "Resume Parser",
                            "description": "AI extraction pipeline",
                            "technologies": ["Python", "FastAPI"],
                            "role": "Lead",
                            "duration": "6 months",
                        }
                    ]
                },
                ai_evaluation={
                    "ai_technical_score": 88,
                    "personality_analysis": {"ownership": 9, "communication": 8},
                    "resume_red_flags": ["Short tenure in 2021"],
                    "strengths": ["Strong backend architecture"],
                    "recommended_upskilling": ["Kubernetes operators"],
                },
            ).to_dict()
        )
        await db["resumes"].insert_one({
            "id": "r_1",
            "company_id": "comp_1",
            "candidate_id": "CND0001",
            "candidate_ref": "c_1",
            "category": "Backend Engineering",
            "uploaded_by_name": "HR Recruiter",
            "s3_url": bucket_s3,
            "ai_evaluation": {"ai_technical_score": 88},
            "upload_date": "2026-02-01T00:00:00+00:00",
        })
        # Cancelled interview newer than scheduled -> ignored for latest non-cancelled
        await db["interviews"].insert_one({
            "id": "iv_cancelled", "company_id": "comp_1", "candidate_id": "c_1",
            "status": "CANCELLED", "scheduled_date": "2026-06-15", "scheduled_time": "16:00", "job_title": "Staff Eng",
        })
        await db["interviews"].insert_one({
            "id": "iv_active", "company_id": "comp_1", "candidate_id": "c_1",
            "status": "SCHEDULED", "scheduled_date": "2026-05-10", "scheduled_time": "14:30", "job_title": "Senior Backend",
            "ai_score": 91.5,
        })

        svc = CandidateService(db)
        listed = await svc.list()
        by_id = {row["id"]: row for row in listed["items"]}

        row1 = by_id["c_1"]
        assert row1["ai_score"] == 91.5
        assert row1["interview_status"] == {
            "assigned": True,
            "status": "SCHEDULED",
            "scheduled_at": "2026-05-10T14:30:00",
            "job_title": "Senior Backend",
        }
        assert row1["category"] == "Backend Engineering"
        assert row1["uploaded_by_name"] == "HR Recruiter"
        assert row1["resume_url"] is not None
        # The middleware signs it before it leaves the server, so the browser never gets the raw bucket URL.
        import json as _json
        from app.core.file_access import sign_bucket_urls
        signed = _json.loads(sign_bucket_urls(_json.dumps({"u": row1["resume_url"]}), "http://app.test"))["u"]
        assert FILE_LINK_PATH in signed

        row_empty = by_id["c_empty"]
        assert row_empty["ai_score"] is None
        assert row_empty["interview_status"] == {"assigned": False, "status": None, "scheduled_at": None, "job_title": None}
        assert row_empty["category"] is None
        assert row_empty["uploaded_by_name"] is None
        assert row_empty["resume_url"] is None

        # Candidate 360 fields
        c360 = await svc.get("c_1")
        assert c360["category"] == "Backend Engineering"
        assert c360["projects"] == [{
            "name": "Resume Parser",
            "description": "AI extraction pipeline",
            "technologies": ["Python", "FastAPI"],
            "role": "Lead",
            "duration": "6 months",
        }]
        assert c360["ai_insights"] == {
            "personality": {"ownership": 9, "communication": 8},
            "red_flags": ["Short tenure in 2021"],
            "strengths": ["Strong backend architecture"],
            "upskilling": ["Kubernetes operators"],
        }

        c360_empty = await svc.get("c_empty")
        assert c360_empty["projects"] == []
        assert c360_empty["ai_insights"] == {"personality": {}, "red_flags": [], "strengths": [], "upskilling": []}
        assert c360_empty["category"] is None


# ── Contract 3: Analytics Reports New Fields & all_time ─────────────────────


@pytest.mark.asyncio
async def test_analytics_reports_experience_distribution_and_success_rate(monkeypatch):
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    monkeypatch.setattr("app.services.analytics_service.get_database", lambda: db)
    AnalyticsService.invalidate_cache()

    with company_scope("comp_1"):
        for cid, exp in [("c1", 1.5), ("c2", 4.0), ("c3", 8.0), ("c4", 12.0)]:
            await db["candidates"].insert_one({"id": cid, "total_experience_years": exp})
        await db["interviews"].insert_one({
            "id": "i1", "status": "COMPLETED", "recommendation": "Selected", "scheduled_date": "2020-01-10", "created_at": "2020-01-10T00:00:00+00:00",
        })
        await db["interviews"].insert_one({
            "id": "i2", "status": "COMPLETED", "recommendation": "Rejected", "scheduled_date": "2020-01-11", "created_at": "2020-01-11T00:00:00+00:00",
        })
        await db["interviews"].insert_one({
            "id": "i3", "status": "COMPLETED", "recommendation": "Selected", "scheduled_date": "2020-01-12", "created_at": "2020-01-12T00:00:00+00:00",
        })

        svc = AnalyticsService()
        # all_time (days=None) captures 2020 records
        report = await svc.get_recruitment_reports(days=None)
        assert report["experience_distribution"] == [
            {"label": "0-2 yrs", "count": 1},
            {"label": "3-5 yrs", "count": 1},
            {"label": "6-10 yrs", "count": 1},
            {"label": "10+ yrs", "count": 1},
        ]
        assert report["interview_success_rate"] == {"selected": 2, "rejected": 1, "rate": 66.7}

    # Empty company returns rate=None
    with company_scope("comp_empty"):
        empty_rep = await AnalyticsService().get_recruitment_reports(days=None)
        assert empty_rep["interview_success_rate"] == {"selected": 0, "rejected": 0, "rate": None}


# ── Contract 4: Dashboard Distributions Company Isolation ───────────────────


@pytest.mark.asyncio
async def test_dashboard_distributions_are_company_scoped(monkeypatch):
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    monkeypatch.setattr("app.services.dashboard_service.get_database", lambda: db)
    DashboardService.invalidate_cache()

    with company_scope("comp_a"):
        await db["resumes"].insert_one({
            "id": "ra1", "redirect_id": None,
            "parsed_data": {"total_experience_years": 9, "primary_domain": "Engineering"},
        })
        dist_a = await DashboardService().get_distributions()

    with company_scope("comp_b"):
        dist_b = await DashboardService().get_distributions()

    assert sum(d["count"] for d in dist_a["seniorityDistribution"]) == 1
    assert dist_b["seniorityDistribution"] == []
    assert dist_b["domainDistribution"] == []


# ── Contract 5: Create Company with admin_phone & extra_admins ──────────────


@pytest.mark.asyncio
async def test_create_company_supports_admin_phone_and_extra_admins():
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    await fake["companies"].insert_one(default_company_doc())

    svc = JobOpeningService.__new__(JobOpeningService)
    svc.company_repo = CompanyRepository(db)
    svc.resume_repo = ResumeRepository(db)

    created = await svc.create_company({
        "name": "Acme Corp",
        "email_domains": ["acme.com"],
        "admin_phone": "+91-9999900000",
        "admin": {
            "full_name": "Main Admin",
            "email": "main@acme.com",
            "password": "Password123!",
        },
        "extra_admins": [
            {"full_name": "Extra One", "email": "extra1@acme.com", "phone": "+91-8888811111"},
            {"full_name": "Extra Two", "email": "extra2@acme.com"},
        ],
    })

    assert created["admin"]["email"] == "main@acme.com"
    assert created["admin"]["phone"] == "+91-9999900000"
    assert created["admin"]["role"] == "admin"
    assert len(created["extra_admins"]) == 2
    assert created["extra_admins"][0]["email"] == "extra1@acme.com"
    assert created["extra_admins"][0]["phone"] == "+91-8888811111"
    assert created["extra_admins"][0]["role"] == "admin"
    assert created["users_count"] == 3

    # Duplicate email between main & extra admin fails cleanly before creating company
    with pytest.raises(ConflictError):
        await svc.create_company({
            "name": "Beta Corp",
            "admin": {"full_name": "A", "email": "dup@beta.com", "password": "Password123!"},
            "extra_admins": [{"full_name": "B", "email": "dup@beta.com"}],
        })


# ── Item 5: /ats/* Company Scoping & Tracking Link ──────────────────────────


@pytest.mark.asyncio
async def test_ats_operations_company_scoping_and_tracking_link(monkeypatch):
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    monkeypatch.setattr("app.services.ats_operations_service.get_database", lambda: db)
    ats = AtsOperationsService()

    with company_scope("comp_a"):
        await db["resumes"].insert_one({
            "id": "res_a",
            "candidate_ref": "cand_a",
            "company_id": "comp_a",
            "company_name": "Alpha Inc",
            "redirect_id": None,
            "parsed_data": {"full_name": "Alice Track"},
            "upload_date": "2026-03-01",
        })
        # Works when called with Phase-6 candidate_ref id
        link = await ats.get_or_create_tracking_token("cand_a", actor="Recruiter A")
        assert link["token"]
        await ats.create_offer({"candidate_name": "Alice Track", "role": "Dev", "ctc": "20 LPA"}, actor="Recruiter A")

    with company_scope("comp_b"):
        assert (await ats.get_kanban_board())["candidates"] == []
        assert await ats.get_offers() == []
        assert (await ats.get_audit_logs())["total"] == 0
        with pytest.raises(NotFoundError):
            await ats.update_tags("res_a", ["VIP"], actor="Recruiter B")

    # Public tracking resolves Company A data without cross-company leak
    tracked = await ats.get_public_tracking_status(link["token"])
    assert tracked is not None
    assert tracked["candidate_first_name"] == "Alice"
    assert tracked["company"] == "Alpha Inc"
