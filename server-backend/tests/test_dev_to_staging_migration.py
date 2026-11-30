"""
Development → staging copy (scripts/migrate_dev_to_staging.py): jobs and applications from before workspaces go
to the company they name, older job skill fields are carried over, and parsed experience text doesn't break the
candidate step. Uses an in-memory database.
"""

import pytest

from scripts.migrate_candidates import _years
from scripts.migrate_dev_to_staging import gap_report, normalise_jobs, place_late_resumes, relink_applications, split_companies
from tests.fake_mongo import FakeDatabase

DP = "co-dp"


@pytest.fixture(autouse=True)
def _no_index_work(monkeypatch):
    """The start-up split also rebuilds indexes, which the in-memory database can't; it is run for real against
    MongoDB by the script's rehearsal. Here only the company-name matching in front of it is under test."""
    import app.repositories.tenant_migration as tm

    async def none(db):
        return {}

    monkeypatch.setattr(tm, "migrate_to_companies", none)


def _db():
    db = FakeDatabase()
    db["companies"].docs = [
        {"id": "default", "name": "Shinelogics", "email_domains": []},
        {"id": DP, "name": "DataPattern", "email_domains": ["datapattern.ai"]},
    ]
    db["job_openings"].docs = [
        {"id": "j1", "title": "Service Desk Analyst", "company_name": "DataPattern", "required_skills": ["ITIL"],
         "preferred_skills": ["ServiceNow"]},
        {"id": "j2", "title": "QA Engineer", "company_name": "Shinelogics", "required_skills": []},
        {"id": "j3", "title": "Lead", "company_id": DP, "company_name": "DataPattern", "primary_skills": ["Go"],
         "required_skills": ["Java"]},
    ]
    db["job_applications"].docs = [
        {"id": "a1", "opening_id": "j1", "resume_id": "r1", "company_name": "datapattern ", "applicant_email": "x@gmail.com"},
        {"id": "a2", "opening_id": "j2", "resume_id": "r2", "company_name": "Unknown Co", "applicant_email": "y@gmail.com"},
    ]
    for coll in ("companies", "job_openings", "job_applications"):  # real documents always have an _id
        for n, d in enumerate(db[coll].docs):
            d["_id"] = f"{coll}-{n}"
    return db


@pytest.mark.asyncio
async def test_jobs_and_applications_go_to_the_company_they_name():
    db = _db()
    stats = await split_companies(db)
    jobs = {j["id"]: j["company_id"] for j in db["job_openings"].docs}
    apps = {a["id"]: a["company_id"] for a in db["job_applications"].docs}
    assert jobs == {"j1": DP, "j2": "default", "j3": DP}
    assert apps == {"a1": DP, "a2": "default"}  # an unknown name falls back to the default company
    assert stats["job_openings matched by company name"] == 2


@pytest.mark.asyncio
async def test_old_skill_fields_are_copied_once_and_never_overwrite():
    db = _db()
    assert await normalise_jobs(db) == {"primary_skills": 1, "secondary_skills": 1}
    jobs = {j["id"]: j for j in db["job_openings"].docs}
    assert jobs["j1"]["primary_skills"] == ["ITIL"] and jobs["j1"]["secondary_skills"] == ["ServiceNow"]
    assert jobs["j3"]["primary_skills"] == ["Go"]  # already set: kept
    assert "primary_skills" not in jobs["j2"]  # nothing to copy
    assert await normalise_jobs(db) == {}


@pytest.mark.asyncio
async def test_gap_report_flags_a_job_in_the_wrong_company():
    db = _db()
    await split_companies(db)
    db["job_openings"].docs[1]["company_id"] = DP  # QA Engineer says Shinelogics but sits in DataPattern
    gaps = (await gap_report(db))["gaps"]
    wrong = gaps["job_openings_in_wrong_company"]
    assert wrong["count"] == 1 and wrong["examples"][0]["title"] == "QA Engineer"


@pytest.mark.parametrize("raw,expected", [(5, 5.0), ("5", 5.0), ("5.5 years", 5.5), ("", None), (None, None), ("n/a", None)])
def test_parsed_experience_becomes_a_number_or_nothing(raw, expected):
    assert _years(raw) == expected


@pytest.mark.asyncio
async def test_resumes_uploaded_after_the_split_go_to_the_uploaders_company():
    db = FakeDatabase()
    db["migrations"].docs = [{"_id": "tenancy_resume_split_v1"}]
    db["users"].docs = [{"id": "u1", "email": "chandru@shinelogics.com", "company_id": "default"},
                        {"id": "u2", "email": "dan@datapattern.ai", "company_id": DP}]
    db["job_openings"].docs = [{"id": "j1", "company_id": DP}]
    db["resumes"].docs = [
        {"id": "r1", "uploaded_by_email": "Chandru@Shinelogics.com"},
        {"id": "r2", "uploaded_by_user_id": "u2"},
        {"id": "r3", "job_opening_id": "j1"},
        {"id": "r4"},
        {"id": "r5", "company_id": DP},
    ]
    assert await place_late_resumes(db, {}) == 4
    assert {r["id"]: r["company_id"] for r in db["resumes"].docs} == {"r1": "default", "r2": DP, "r3": DP, "r4": "default", "r5": DP}


@pytest.mark.asyncio
async def test_late_resume_placement_waits_for_the_split_itself():
    db = FakeDatabase()
    db["resumes"].docs = [{"id": "r1"}]
    assert await place_late_resumes(db, {}) == 0 and "company_id" not in db["resumes"].docs[0]


@pytest.mark.asyncio
async def test_application_with_a_replaced_resume_points_at_the_newest_one_in_its_company():
    db = FakeDatabase()
    db["resumes"].docs = [
        {"id": "old-dp", "company_id": DP, "parsed_data": {"email": "a@x.com"}, "upload_date": "2026-11-01"},
        {"id": "new-dp", "company_id": DP, "parsed_data": {"email": "A@x.com"}, "upload_date": "2026-11-20"},
        {"id": "other-co", "company_id": "default", "parsed_data": {"email": "a@x.com"}, "upload_date": "2026-11-25"},
    ]
    db["job_applications"].docs = [
        {"id": "a1", "company_id": DP, "resume_id": "gone", "applicant_email": "a@x.com"},
        {"id": "a2", "company_id": DP, "resume_id": "gone", "applicant_email": "nobody@x.com"},
        {"id": "a3", "company_id": DP, "resume_id": "old-dp", "applicant_email": "a@x.com"},
    ]
    assert await relink_applications(db) == 1
    apps = {a["id"]: a for a in db["job_applications"].docs}
    assert apps["a1"]["resume_id"] == "new-dp" and apps["a1"]["previous_resume_id"] == "gone"
    assert apps["a2"]["resume_id"] == "gone"  # no resume for that person: left for a person to decide
    assert apps["a3"]["resume_id"] == "old-dp"  # still exists: untouched
