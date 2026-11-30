import asyncio
"""Tests for scheduled retention purge job_runs recording and truthful HealthService reporting (Task 7)."""

from datetime import timedelta
from typing import Any, cast

import pytest

from app.core.config import settings
from app.services.health_service import HealthService
from app.services.retention_service import RetentionService, run_retention_purge_pass, start_retention_purge_loop
from app.utils.constants import CANDIDATES_COLLECTION, COMPANIES_COLLECTION, JOB_RUNS_COLLECTION
from app.utils.helpers import utc_now
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio


async def test_health_service_reports_never_run_when_no_job_runs():
    raw = FakeDatabase()
    report = await HealthService(cast(Any, raw)).get_system_health()
    jobs = {j["name"]: j for j in report["background_jobs"]}
    assert set(jobs.keys()) == {
        "data_retention_nightly",
        "interview_reminders",
        "monthly_usage_meter_reset",
        "audit_log_rotation",
    }
    for job in jobs.values():
        assert job["status"] == "never run"
        assert job["last_status"] == "never run"
        assert job["last_run"] is None
        assert job["failure_count"] == 0


async def test_retention_purge_pass_records_job_runs_and_health_reports_it():
    raw = FakeDatabase()
    old_ts = (utc_now() - timedelta(days=400)).isoformat()
    new_ts = utc_now().isoformat()

    raw[COMPANIES_COLLECTION].docs.append({
        "id": "comp-a",
        "name": "Acme",
        "tenant_settings": {"data_retention_months": 6},
    })
    raw[CANDIDATES_COLLECTION].docs.extend([
        {"id": "c-old", "company_id": "comp-a", "full_name": "Old", "status": "rejected", "updated_at": old_ts, "merged_into": None},
        {"id": "c-new", "company_id": "comp-a", "full_name": "New", "status": "rejected", "updated_at": new_ts, "merged_into": None},
    ])

    result = await run_retention_purge_pass(cast(Any, raw))
    assert result["status"] == "success"
    assert result["counts"]["candidates"] == 1
    assert [c["id"] for c in raw[CANDIDATES_COLLECTION].docs] == ["c-new"]

    assert len(raw[JOB_RUNS_COLLECTION].docs) == 1
    run_doc = raw[JOB_RUNS_COLLECTION].docs[0]
    assert run_doc["job_name"] == "data_retention_nightly"
    assert run_doc["started_at"] and run_doc["finished_at"]
    assert run_doc["status"] == "success"
    assert run_doc["counts"]["candidates"] == 1

    health = await HealthService(cast(Any, raw)).get_system_health()
    jobs = {j["name"]: j for j in health["background_jobs"]}
    assert jobs["data_retention_nightly"]["last_status"] == "success"
    assert jobs["data_retention_nightly"]["last_run"] == run_doc["finished_at"]
    assert jobs["data_retention_nightly"]["failure_count"] == 0
    assert jobs["monthly_usage_meter_reset"]["status"] == "never run"
    assert jobs["audit_log_rotation"]["status"] == "never run"


async def test_retention_purge_failure_recorded_and_reported(monkeypatch):
    raw = FakeDatabase()
    raw[COMPANIES_COLLECTION].docs.append({
        "id": "comp-a",
        "name": "Acme",
        "tenant_settings": {"data_retention_months": 6},
    })

    async def boom(*args, **kwargs):
        raise RuntimeError("DB failure")

    monkeypatch.setattr(RetentionService, "run_retention_job", boom)

    result = await run_retention_purge_pass(cast(Any, raw))
    assert result["status"] == "failed"

    health = await HealthService(cast(Any, raw)).get_system_health()
    jobs = {j["name"]: j for j in health["background_jobs"]}
    assert jobs["data_retention_nightly"]["last_status"] == "failed"
    assert jobs["data_retention_nightly"]["failure_count"] == 1


async def test_retention_loop_setting_and_cancellation():
    assert settings.RETENTION_PURGE_ENABLED is True
    raw = FakeDatabase()
    task = start_retention_purge_loop(cast(Any, raw), interval_seconds=3600)
    try:
        assert not task.done()
    finally:
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
