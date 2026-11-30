"""Tests for evaluation form routes: description persistence and form editing/deletion."""

from typing import Any

import pytest

from app.core.exceptions import BadRequestError, NotFoundError
from app.core.tenant import ScopedDatabase, company_scope
from app.repositories.base_repository import BaseRepository
from app.routes.evaluation import (
    EvaluationCriterionPayload,
    EvaluationFormPayload,
    create_form,
    delete_form,
    update_form,
)
from app.services.evaluation_service import EvaluationService
from app.utils.constants import (
    EVALUATION_FORMS_COLLECTION,
    INTERVIEW_EVALUATIONS_COLLECTION,
    INTERVIEW_PANELS_COLLECTION,
    INTERVIEWS_COLLECTION,
)
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio


def _eval_service(raw: FakeDatabase) -> EvaluationService:
    db: Any = ScopedDatabase(raw)
    return EvaluationService(
        panels=BaseRepository(db, INTERVIEW_PANELS_COLLECTION),
        forms=BaseRepository(db, EVALUATION_FORMS_COLLECTION),
        evaluations=BaseRepository(db, INTERVIEW_EVALUATIONS_COLLECTION),
        interviews=BaseRepository(db, INTERVIEWS_COLLECTION),
    )


async def test_create_and_update_evaluation_form_preserves_descriptions_and_validates():
    raw = FakeDatabase()
    svc = _eval_service(raw)
    actor = {"id": "u-admin", "role": "admin"}

    payload = EvaluationFormPayload(
        name="Backend Round 1",
        job_id="job-1",
        round_number=1,
        scale_max=5,
        criteria=[
            EvaluationCriterionPayload(id="algo", label="Algorithms", description="Data structures and complexity", weight=60),
            EvaluationCriterionPayload(id="comm", label="Communication", description="Clarity under pressure", weight=40),
        ],
    )

    with company_scope("comp-a"):
        created = await create_form(payload, current_user=actor, service=svc)
        assert created["name"] == "Backend Round 1"
        assert created["criteria"][0]["description"] == "Data structures and complexity"

        updated_payload = EvaluationFormPayload(
            name="Backend Round 1 (Updated)",
            job_id="job-1",
            round_number=1,
            scale_max=5,
            criteria=[
                EvaluationCriterionPayload(id="algo", label="Algorithms & Coding", description="Clean code", weight=70),
                EvaluationCriterionPayload(id="comm", label="Communication", description="Teamwork", weight=30),
            ],
        )
        updated = await update_form(created["id"], updated_payload, service=svc)
        assert updated["name"] == "Backend Round 1 (Updated)"
        assert updated["criteria"][0]["weight"] == 70
        assert updated["criteria"][0]["description"] == "Clean code"

        deleted = await delete_form(created["id"], service=svc)
        assert deleted == {"deleted": True}

        with pytest.raises(NotFoundError):
            await update_form("missing-id", updated_payload, service=svc)

        bad_payload = EvaluationFormPayload(
            name="Dup IDs",
            scale_max=5,
            criteria=[
                EvaluationCriterionPayload(id="dup", label="A", weight=50),
                EvaluationCriterionPayload(id="dup", label="B", weight=50),
            ],
        )
        created_2 = await create_form(payload, current_user=actor, service=svc)
        with pytest.raises(BadRequestError):
            await update_form(created_2["id"], bad_payload, service=svc)
