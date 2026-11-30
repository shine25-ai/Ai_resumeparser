"""Tests for automatic & lazy creation of the default 7 evaluation criteria (Task 5)."""

from typing import Any, cast

import pytest

from app.core.tenant import ScopedDatabase, company_scope
from app.repositories.base_repository import BaseRepository
from app.repositories.company_repository import CompanyRepository
from app.repositories.job_repository import JobApplicationRepository, JobOpeningRepository, ApplicantVerificationRepository
from app.repositories.resume_repository import ResumeRepository
from app.services.evaluation_service import DEFAULT_EVALUATION_CRITERIA, EvaluationService, ensure_default_evaluation_form
from app.services.job_opening_service import JobOpeningService
from app.utils.constants import (
    EVALUATION_FORMS_COLLECTION,
    INTERVIEW_EVALUATIONS_COLLECTION,
    INTERVIEW_PANELS_COLLECTION,
    INTERVIEWS_COLLECTION,
    ROLES_COLLECTION,
)
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio


async def test_company_creation_auto_creates_default_seven_competencies():
    raw = FakeDatabase()
    raw[ROLES_COLLECTION].docs.append({"id": "r-admin", "slug": "admin", "name": "Admin", "permissions": []})
    db = ScopedDatabase(cast(Any, raw))

    job_svc = JobOpeningService(
        opening_repo=JobOpeningRepository(cast(Any, db)),
        application_repo=JobApplicationRepository(cast(Any, db)),
        verification_repo=ApplicantVerificationRepository(cast(Any, db)),
        resume_repo=ResumeRepository(cast(Any, db)),
        resume_service=cast(Any, object()),
        company_repo=CompanyRepository(cast(Any, db)),
    )

    created = await job_svc.create_company({"name": "Acme Corp"})
    cid = created["id"]

    forms = [f for f in raw[EVALUATION_FORMS_COLLECTION].docs if f.get("company_id") == cid]
    assert len(forms) == 1
    assert forms[0]["scale_max"] == 5
    assert [c["id"] for c in forms[0]["criteria"]] == [c["id"] for c in DEFAULT_EVALUATION_CRITERIA]
    assert sum(c["weight"] for c in forms[0]["criteria"]) == 100

    # Calling ensure_default_evaluation_form again is idempotent
    with company_scope(cid):
        await ensure_default_evaluation_form(db, cid)
    assert len([f for f in raw[EVALUATION_FORMS_COLLECTION].docs if f.get("company_id") == cid]) == 1


async def test_lazy_creation_on_first_list_forms_and_idempotent():
    raw = FakeDatabase()
    db = ScopedDatabase(cast(Any, raw))

    def _eval_svc() -> EvaluationService:
        return EvaluationService(
            panels=BaseRepository(cast(Any, db), INTERVIEW_PANELS_COLLECTION),
            forms=BaseRepository(cast(Any, db), EVALUATION_FORMS_COLLECTION),
            evaluations=BaseRepository(cast(Any, db), INTERVIEW_EVALUATIONS_COLLECTION),
            interviews=BaseRepository(cast(Any, db), INTERVIEWS_COLLECTION),
        )

    with company_scope("comp-lazy"):
        svc = _eval_svc()
        first = await svc.list_forms()
        assert len(first) == 1
        assert len(first[0]["criteria"]) == 7
        assert sum(c["weight"] for c in first[0]["criteria"]) == 100

        # Second read does not duplicate
        second = await svc.list_forms()
        assert len(second) == 1
        assert second[0]["id"] == first[0]["id"]

    # Another company still gets its own isolated default
    with company_scope("comp-other"):
        other = await _eval_svc().list_forms()
        assert len(other) == 1
        assert other[0]["id"] != first[0]["id"]
    assert len(raw[EVALUATION_FORMS_COLLECTION].docs) == 2
