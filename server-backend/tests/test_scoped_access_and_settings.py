"""
Tests for Items 1, 2, and 3:
1. Role-based scoped data access for Interviewer and Hiring Manager (without jobs:edit).
2. Enforced platform settings (allowed_resume_types with cache, security.session_timeout_minutes)
   and company tenant settings (duplicate_check, calendar_scheduling).
3. Skill recalculation after candidate update, candidate/resume merge, and application corrections.
"""

from datetime import datetime, timezone
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from starlette.datastructures import UploadFile

from app.core.config import settings
from app.core.dependencies import resolve_user_data_scope
from app.core.exceptions import ConflictError, FileUploadError, NotFoundError
from app.core.security import decode_jwt_token
from app.core.tenant import ScopedDatabase, company_scope
from app.models.candidate import CandidateDocument
from app.models.company import TenantSettings, default_company_doc
from app.repositories.resume_log_repository import ResumeLogRepository
from app.repositories.resume_repository import ResumeRepository
from app.repositories.user_repository import UserRepository
from app.services.application_service import ApplicationService
from app.services.auth_service import AuthService
from app.services.branding_service import (
    BrandingService,
    get_allowed_resume_types,
    get_session_timeout_minutes,
    invalidate_platform_settings_cache,
)
from app.services.candidate_service import CandidateService, link_resume_to_candidate
from app.services.interview_invites import InterviewInviteService, KIND_INVITE
from app.services.job_management import JobManagementService
from app.services.pipeline_service import PipelineService
from app.services.resume_service import ResumeService
from tests.fake_mongo import FakeDatabase


# ── Helpers ──────────────────────────────────────────────────────────────────


def _pdf_upload(name: str = "resume.pdf") -> UploadFile:
    return UploadFile(filename=name, file=BytesIO(b"%PDF-1.4 sample resume content"))


def _docx_upload(name: str = "resume.docx") -> UploadFile:
    # Minimal zip-like header containing word/ as required by content_matches_extension
    return UploadFile(filename=name, file=BytesIO(b"PK\x03\x04dummy-content-word/document.xml"))


# ── Item 1: Scoped Access for Interviewers & Hiring Managers ─────────────────


@pytest.mark.asyncio
async def test_interviewer_scoped_to_assigned_interviews_only():
    fake = FakeDatabase()
    db = ScopedDatabase(fake)

    with company_scope("comp_1"):
        await db["job_openings"].insert_one({"id": "job_1", "title": "Backend Engineer", "status": "OPEN", "created_at": "2026-01-01"})
        await db["job_openings"].insert_one({"id": "job_2", "title": "Frontend Engineer", "status": "OPEN", "created_at": "2026-01-02"})
        await db["companies"].insert_one({"id": "comp_1", "name": "Comp One"})

        await db["candidates"].insert_one(
            CandidateDocument(id="cand_1", company_id="comp_1", full_name="Alice", email="alice@x.com", normalized_email="alice@x.com").to_dict()
        )
        await db["candidates"].insert_one(
            CandidateDocument(id="cand_2", company_id="comp_1", full_name="Bob", email="bob@x.com", normalized_email="bob@x.com").to_dict()
        )

        await db["job_applications"].insert_one({
            "id": "app_1", "opening_id": "job_1", "opening_title": "Backend Engineer",
            "candidate_id": "cand_1", "applicant_email": "alice@x.com", "resume_id": "res_1",
            "stage_id": "interview", "stage": "Interview", "submitted_at": "2026-01-03T10:00:00",
        })
        await db["job_applications"].insert_one({
            "id": "app_2", "opening_id": "job_2", "opening_title": "Frontend Engineer",
            "candidate_id": "cand_2", "applicant_email": "bob@x.com", "resume_id": "res_2",
            "stage_id": "interview", "stage": "Interview", "submitted_at": "2026-01-04T10:00:00",
        })

        # Interview 1 assigned to int_1; Interview 2 assigned to int_2
        await db["interviews"].insert_one({
            "id": "iv_1", "job_id": "job_1", "application_id": "app_1",
            "candidate_id": "cand_1", "interviewer_id": "u_int1", "status": "SCHEDULED",
        })
        await db["interviews"].insert_one({
            "id": "iv_2", "job_id": "job_2", "application_id": "app_2",
            "candidate_id": "cand_2", "interviewer_id": "u_int2", "status": "SCHEDULED",
        })

        interviewer = {"id": "u_int1", "email": "int1@comp.com", "role": "interviewer", "permissions": ["jobs:view", "candidates:view", "pipeline:view"]}
        admin = {"id": "u_admin", "email": "admin@comp.com", "role": "admin", "permissions": []}

        scope = await resolve_user_data_scope(db, interviewer)
        assert scope.scoped is True
        assert scope.job_ids == {"job_1"}
        assert scope.application_ids == {"app_1"}
        assert scope.candidate_ids == {"cand_1"}

        job_svc = JobManagementService(db)
        assert [j["id"] for j in await job_svc.list(user=interviewer)] == ["job_1"]
        assert len(await job_svc.list(user=admin)) == 2
        with pytest.raises(NotFoundError):
            await job_svc.get("job_2", user=interviewer)

        cand_svc = CandidateService(db)
        cands = await cand_svc.list(user=interviewer)
        assert [c["id"] for c in cands["items"]] == ["cand_1"]
        with pytest.raises(NotFoundError):
            await cand_svc.get("cand_2", user=interviewer)

        app_svc = ApplicationService(db)
        apps = await app_svc.list(user=interviewer)
        assert [a["id"] for a in apps["items"]] == ["app_1"]
        with pytest.raises(NotFoundError):
            await app_svc.get("app_2", user=interviewer)

        pipe_svc = PipelineService(db)
        board = await pipe_svc.get_kanban_board(user=interviewer)
        card_app_ids = [c["id"] for col in board["columns"] for c in col["cards"]]
        assert card_app_ids == ["app_1"]
        with pytest.raises(NotFoundError):
            await pipe_svc.get_application_history("app_2", user=interviewer)


@pytest.mark.asyncio
async def test_hiring_manager_without_jobs_edit_is_scoped_and_unlimited_roles_bypass():
    fake = FakeDatabase()
    db = ScopedDatabase(fake)

    with company_scope("comp_1"):
        await db["companies"].insert_one({"id": "comp_1", "name": "Comp One"})
        await db["job_openings"].insert_one({
            "id": "job_hm", "title": "Data Scientist", "status": "OPEN",
            "hiring_manager": {"id": "u_hm1", "name": "HM One"}, "created_at": "2026-01-01",
        })
        await db["job_openings"].insert_one({
            "id": "job_rec_field", "title": "ML Ops", "status": "OPEN",
            "recruiter_id": "u_hm1", "created_at": "2026-01-02",
        })
        await db["job_openings"].insert_one({
            "id": "job_other", "title": "HR Generalist", "status": "OPEN",
            "hiring_manager": {"id": "u_hm2", "name": "HM Two"}, "created_at": "2026-01-03",
        })

        await db["candidates"].insert_one(
            CandidateDocument(id="cand_a", company_id="comp_1", full_name="Cand A", email="a@x.com", normalized_email="a@x.com").to_dict()
        )
        await db["candidates"].insert_one(
            CandidateDocument(id="cand_b", company_id="comp_1", full_name="Cand B", email="b@x.com", normalized_email="b@x.com").to_dict()
        )
        await db["job_applications"].insert_one({
            "id": "app_a", "opening_id": "job_hm", "opening_title": "Data Scientist",
            "candidate_id": "cand_a", "applicant_email": "a@x.com", "resume_id": "res_a",
            "stage_id": "applied", "submitted_at": "2026-01-04T10:00:00",
        })
        await db["job_applications"].insert_one({
            "id": "app_b", "opening_id": "job_other", "opening_title": "HR Generalist",
            "candidate_id": "cand_b", "applicant_email": "b@x.com", "resume_id": "res_b",
            "stage_id": "applied", "submitted_at": "2026-01-04T10:00:00",
        })

        hm_restricted = {"id": "u_hm1", "role": "hiring_manager", "permissions": ["jobs:view", "candidates:view", "pipeline:view"]}
        hm_editor = {"id": "u_hm1", "role": "hiring_manager", "permissions": ["jobs:view", "jobs:edit", "candidates:view"]}

        scope = await resolve_user_data_scope(db, hm_restricted)
        assert scope.scoped is True
        assert scope.job_ids == {"job_hm", "job_rec_field"}
        assert scope.application_ids == {"app_a"}
        assert scope.candidate_ids == {"cand_a"}

        job_svc = JobManagementService(db)
        assert {j["id"] for j in await job_svc.list(user=hm_restricted)} == {"job_hm", "job_rec_field"}
        with pytest.raises(NotFoundError):
            await job_svc.get("job_other", user=hm_restricted)

        # HM with jobs:edit is NOT scoped
        assert (await resolve_user_data_scope(db, hm_editor)).scoped is False
        assert len(await job_svc.list(user=hm_editor)) == 3

        # Admin, company_admin, hr_admin, recruiter, superadmin are NOT scoped
        for role in ("admin", "company_admin", "hr_admin", "recruiter", "superadmin"):
            assert (await resolve_user_data_scope(db, {"id": "x", "role": role, "permissions": []})).scoped is False


# ── Item 2: Enforced Platform & Tenant Settings ──────────────────────────────


@pytest.mark.asyncio
async def test_allowed_resume_types_enforced_and_cached(monkeypatch):
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    invalidate_platform_settings_cache()

    with company_scope("comp_1"):
        # Default fallback before platform_settings is saved
        assert await get_allowed_resume_types(db) == {"pdf", "doc", "docx"}

        branding = BrandingService(db)
        await branding.save_platform_settings({"allowed_resume_types": ["pdf"]})
        assert await get_allowed_resume_types(db) == {"pdf"}

        # Modify raw doc directly without invalidation -> cache still returns ["pdf"] briefly
        await fake["platform_settings"].update_one({"id": "platform"}, {"$set": {"allowed_resume_types": ["doc"]}})
        assert await get_allowed_resume_types(db) == {"pdf"}

        # Saving via BrandingService invalidates cache immediately
        await branding.save_platform_settings({"allowed_resume_types": ["pdf", "doc"]})
        assert await get_allowed_resume_types(db) == {"pdf", "doc"}

        # Staff upload & careers apply both reject .docx when only pdf/doc are allowed
        await branding.save_platform_settings({"allowed_resume_types": ["pdf"]})
        r_svc = ResumeService(ResumeRepository(db), resume_log_repo=ResumeLogRepository(db))
        with pytest.raises(FileUploadError):
            await r_svc.upload_and_process_resume("u_1", _docx_upload(), background_tasks=SimpleNamespace(add_task=lambda *a, **k: None))

        app_svc = ApplicationService(db)
        with pytest.raises(FileUploadError):
            await app_svc.upload_resume({"id": "open_1", "company_id": "comp_1"}, "cand@x.com", _docx_upload())


@pytest.mark.asyncio
async def test_session_timeout_minutes_controls_access_token_lifetime():
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    invalidate_platform_settings_cache()

    # Fallback when unset
    assert await get_session_timeout_minutes(db) == settings.ACCESS_TOKEN_EXPIRE_MINUTES

    branding = BrandingService(db)
    await branding.save_platform_settings({"security": {"session_timeout_minutes": 45}})
    assert await get_session_timeout_minutes(db) == 45

    auth = AuthService(UserRepository(db))
    tokens = await auth._issue_tokens_with_platform_ttl({"id": "u_1", "role": "admin"})
    assert tokens.expires_in_minutes == 45
    decoded = decode_jwt_token(tokens.access_token)
    ttl_seconds = decoded["exp"] - decoded["iat"]
    assert 44 * 60 <= ttl_seconds <= 46 * 60


@pytest.mark.asyncio
async def test_duplicate_check_setting_controls_flagging_and_default_is_on(monkeypatch, tmp_path):
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    invalidate_platform_settings_cache()

    assert TenantSettings().duplicate_check is True

    with company_scope("comp_1"):
        await fake["companies"].insert_one({**default_company_doc(), "id": "comp_1", "tenant_settings": {"duplicate_check": False}})
        await db["candidates"].insert_one(
            CandidateDocument(
                id="cand_existing",
                company_id="comp_1",
                full_name="Existing",
                email="old@x.com",
                normalized_email="old@x.com",
                phone="9876543210",
                normalized_phone="9876543210",
            ).to_dict()
        )
        await db["resumes"].insert_one({
            "id": "res_new",
            "company_id": "comp_1",
            "file_hash": "hash123",
            "parsed_data": {"full_name": "New Person", "email": "new@x.com", "phone": "9876543210", "primary_skills": []},
            "status": "PARSED",
        })
        new_cid = await link_resume_to_candidate(db, "res_new")
        created_cand = await db["candidates"].find_one({"id": new_cid})
        # duplicate_check is False -> phone duplicate flag skipped
        assert created_cand["possible_duplicate_of"] == []

        # Also skip exact file-hash ConflictError on upload when duplicate_check is False
        await db["resumes"].insert_one({
            "id": "res_dup_hash",
            "company_id": "comp_1",
            "file_hash": "samehash",
            "original_filename": "orig.pdf",
        })
        r_svc = ResumeService(ResumeRepository(db), resume_log_repo=ResumeLogRepository(db))
        r_svc.upload_dir = tmp_path
        monkeypatch.setattr(r_svc.s3_service, "upload_file", lambda *a, **k: "https://s3/res_x.pdf")
        monkeypatch.setattr(r_svc, "_extract_text_from_file", lambda *a, **k: "text")
        monkeypatch.setattr(r_svc.resume_repo, "find_by_file_hash", AsyncMock(return_value={"id": "res_dup_hash"}))

        pdf = _pdf_upload("same.pdf")
        # Upload proceeds without ConflictError when duplicate_check=False
        resp = await r_svc.upload_and_process_resume("u_1", pdf, background_tasks=SimpleNamespace(add_task=lambda *a, **k: None))
        assert resp.id

        # Turning duplicate_check back ON rejects same file hash
        await fake["companies"].update_one({"id": "comp_1"}, {"$set": {"tenant_settings": {"duplicate_check": True}}})
        with pytest.raises(ConflictError):
            await r_svc.upload_and_process_resume("u_1", _pdf_upload("same2.pdf"), background_tasks=SimpleNamespace(add_task=lambda *a, **k: None))


@pytest.mark.asyncio
async def test_calendar_scheduling_controls_ics_attachment_with_true_default(monkeypatch):
    fake = FakeDatabase()
    db = ScopedDatabase(fake)

    assert TenantSettings().calendar_scheduling is True

    sent_messages = []

    async def fake_context(_db, company_id=None):
        return {"company_name": "CalCo", "app_name": "HireLogics", "primary": "#1c7975", "accent": "#3b82f6"}

    monkeypatch.setattr("app.services.interview_invites._deliver", lambda cfg, msg: sent_messages.append(msg))
    monkeypatch.setattr("app.services.interview_invites.email_context", fake_context)
    monkeypatch.setattr("app.services.interview_invites.decrypt_password", lambda v: "pw")

    fake_cfg = SimpleNamespace(
        smtp_server="smtp.example.com",
        smtp_port=587,
        smtp_username="bot@example.com",
        smtp_password="enc",
        use_tls=True,
        use_ssl=False,
        sender_email="hr@example.com",
        sender_name="HR",
    )
    settings_repo = SimpleNamespace(get_email_config=AsyncMock(return_value=fake_cfg))

    class _IvRepo:
        def __init__(self, doc):
            self.doc = doc

        async def get_by_id(self, _id):
            return dict(self.doc)

        async def update(self, _id, _changes):
            return None

    iv_doc = {
        "id": "iv_cal_1",
        "company_id": "comp_cal",
        "candidate_name": "Alice",
        "candidate_email": "alice@x.com",
        "job_title": "Engineer",
        "round_number": 1,
        "scheduled_date": "2026-06-01",
        "scheduled_time": "10:00",
        "timezone": "Asia/Kolkata",
        "duration_minutes": 45,
        "interviewer_email": "int@x.com",
    }

    with company_scope("comp_cal"):
        await fake["companies"].insert_one({"id": "comp_cal", "name": "CalCo", "tenant_settings": {"calendar_scheduling": False}})
        svc = InterviewInviteService(db, _IvRepo(iv_doc), settings_repo=settings_repo)
        res_off = await svc.send("iv_cal_1", KIND_INVITE)
        assert res_off["sent"] is True
        attachments_off = [p.get_filename() for p in sent_messages[-1].walk() if p.get_filename()]
        assert "interview.ics" not in attachments_off

        await fake["companies"].update_one({"id": "comp_cal"}, {"$set": {"tenant_settings": {"calendar_scheduling": True}}})
        res_on = await svc.send("iv_cal_1", KIND_INVITE)
        assert res_on["sent"] is True
        attachments_on = [p.get_filename() for p in sent_messages[-1].walk() if p.get_filename()]
        assert "interview.ics" in attachments_on


# ── Item 3: Recalculate Skills After Update, Merge & Application Corrections ─


@pytest.mark.asyncio
async def test_skills_recalculated_on_update_merge_and_corrections():
    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    actor = {"id": "u_rec", "full_name": "Recruiter", "email": "rec@comp.com", "role": "admin"}

    with company_scope("comp_1"):
        await db["candidates"].insert_one(
            CandidateDocument(
                id="c_1", company_id="comp_1", full_name="Alice", email="a@x.com", normalized_email="a@x.com",
                skills=["Python"], total_experience_years=4.0,
            ).to_dict()
        )
        await db["resumes"].insert_one({
            "id": "r_1", "company_id": "comp_1", "candidate_id": "CND0001", "candidate_ref": "c_1", "file_path": "resumes/r_1.pdf", "upload_date": "2026-11-01T10:00:00Z",
            "user_id": "u_rec", "status": "PARSED",
            "parsed_data": {"full_name": "Alice", "email": "a@x.com", "primary_skills": ["Python"], "total_experience_years": 4.0},
        })

        cand_svc = CandidateService(db)
        # 1. Profile update recalculates candidate_skills
        await cand_svc.update("c_1", {"skills": ["Python", "FastAPI"]}, actor)
        c1_skills = await db["candidate_skills"].find({"candidate_id": "c_1"}, {"_id": 0}).to_list(length=50)
        assert {"Python", "FastAPI"}.issubset({s["skill_name"] for s in c1_skills})

        # 2. Candidate merge recalculates primary candidate_skills
        await db["candidates"].insert_one(
            CandidateDocument(
                id="c_2", company_id="comp_1", full_name="Alice Alt", email="a2@x.com", normalized_email="a2@x.com",
                skills=["Docker"], total_experience_years=5.0,
            ).to_dict()
        )
        await cand_svc.merge("c_1", "c_2", actor)
        merged_skills = await db["candidate_skills"].find({"candidate_id": "c_1"}, {"_id": 0}).to_list(length=50)
        assert {"Python", "FastAPI", "Docker"}.issubset({s["skill_name"] for s in merged_skills})

        # 3. Application corrections recalculate candidate_skills
        await db["job_applications"].insert_one({
            "id": "app_corr",
            "company_id": "comp_1",
            "opening_id": "job_1",
            "opening_title": "Backend Engineer",
            "applicant_email": "a@x.com",
            "submitted_at": "2026-11-01T10:00:00Z",
            "applicant_email": "a@x.com",
            "resume_id": "r_1",
            "form": {"personal": {"full_name": "Alice"}, "skills": ["Python", "Kubernetes"], "total_experience_years": 5},
        })
        app_svc = ApplicationService(db)
        await app_svc.apply_corrections("app_corr", ["skills"], actor)
        corrected_skills = await db["candidate_skills"].find({"candidate_id": "c_1"}, {"_id": 0}).to_list(length=50)
        assert "Kubernetes" in {s["skill_name"] for s in corrected_skills}

        # 4. ResumeService.merge_resume also recalculates candidate_skills
        await db["resumes"].insert_one({
            "id": "r_new_merge", "company_id": "comp_1", "candidate_id": "CND0002", "user_id": "u_rec",
            "original_filename": "cv2.pdf", "filename": "cv2.pdf", "file_path": "resumes/r_new_merge.pdf", "upload_date": "2026-11-02T10:00:00Z",
            "parsed_data": {"primary_skills": ["GraphQL"]}, "status": "PARSED",
        })
        r_svc = ResumeService(ResumeRepository(db), resume_log_repo=ResumeLogRepository(db))
        await r_svc.merge_resume("r_new_merge", "r_1", user_id="u_rec", is_admin=True)
        res_merged_skills = await db["candidate_skills"].find({"candidate_id": "c_1"}, {"_id": 0}).to_list(length=50)
        assert "GraphQL" in {s["skill_name"] for s in res_merged_skills}


@pytest.mark.asyncio
async def test_resume_export_only_includes_allowed_candidates(monkeypatch):
    from app.services.resume_service import ResumeService as _RS

    rows = [
        {"id": "r_a", "candidate_ref": "c_a", "full_name": "A"},
        {"id": "r_b", "candidate_ref": "c_b", "full_name": "B"},
    ]

    class _Repo:
        async def filter_resumes(self, **_kw):
            return {"resumes": [dict(r) for r in rows]}

    svc = _RS.__new__(_RS)
    svc.resume_repo = _Repo()

    async def _same(resumes):
        return resumes

    monkeypatch.setattr(svc, "enrich_resumes_with_interviews", _same)
    stream, _name, _media = await svc.export_resumes(user_id="u", export_format="csv", allowed_candidate_ids={"c_b"})
    body = stream if isinstance(stream, (str, bytes)) else b"".join([c if isinstance(c, bytes) else c.encode() for c in stream])
    text = body.decode() if isinstance(body, bytes) else body
    assert "r_b" in text or ",B," in text
    assert "r_a" not in text

    stream, _name, _media = await svc.export_resumes(user_id="u", export_format="csv", allowed_candidate_ids=set())
    body = stream if isinstance(stream, (str, bytes)) else b"".join([c if isinstance(c, bytes) else c.encode() for c in stream])
    text = body.decode() if isinstance(body, bytes) else body
    assert "r_a" not in text and "r_b" not in text


@pytest.mark.asyncio
async def test_hiring_manager_with_page_names_is_still_scoped():
    """The request user carries already-expanded permissions, including page names such as "database";
    those must not count as jobs:edit and lift the hiring manager's limits."""
    from app.core.dependencies import resolve_user_data_scope

    fake = FakeDatabase()
    db = ScopedDatabase(fake)
    with company_scope("comp_1"):
        await db["job_openings"].insert_one({"id": "j_mine", "company_id": "comp_1", "hiring_manager": {"id": "hm_1"}})
        await db["job_openings"].insert_one({"id": "j_other", "company_id": "comp_1", "created_by": {"id": "someone"}})
        user = {"id": "hm_1", "email": "hm@x.com", "role": "hiring_manager",
                "permissions": ["database", "dashboard", "jobs:view", "jobs:approve", "candidates:view"]}
        scope = await resolve_user_data_scope(db, user)
        assert scope.scoped is True
        assert scope.job_ids == {"j_mine"}
