"""Tests for forgot-password and reset-password endpoints (Task 8)."""

import hashlib
import re
from datetime import timedelta
from typing import Any, cast

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.core.database import db_manager
from app.core.security import hash_password, verify_password
from app.core.tenant import ScopedDatabase
from app.main import app
from app.services import mailer
from app.utils.constants import COMPANIES_COLLECTION, PASSWORD_RESETS_COLLECTION, USERS_COLLECTION
from app.utils.helpers import utc_now
from tests.fake_mongo import FakeDatabase

pytestmark = pytest.mark.asyncio

CO = "acme"


@pytest.fixture
def fake_db(monkeypatch):
    fdb = FakeDatabase()
    monkeypatch.setattr(db_manager, "db", fdb)
    monkeypatch.setattr(db_manager, "get_raw_db", lambda: fdb)
    monkeypatch.setattr(db_manager, "get_db", lambda: ScopedDatabase(cast(Any, fdb)))
    return fdb


def _seed_user_and_smtp(fdb: FakeDatabase):
    fdb[COMPANIES_COLLECTION].docs.append({"id": CO, "name": "Acme", "slug": "acme", "is_active": True})
    fdb["settings"].docs.append({
        "type": "email_config",
        "company_id": CO,
        "smtp_server": "smtp.acme.com",
        "smtp_port": 587,
        "smtp_username": "noreply@acme.com",
        "smtp_password": "",
        "sender_name": "Acme Support",
        "sender_email": "noreply@acme.com",
        "use_tls": True,
        "use_ssl": False,
    })
    fdb[USERS_COLLECTION].docs.extend([
        {
            "id": "u-active",
            "company_id": CO,
            "email": "alice@acme.com",
            "full_name": "Alice",
            "password": hash_password("OldPassword@123"),
            "role": "recruiter",
            "is_active": True,
        },
        {
            "id": "u-inactive",
            "company_id": CO,
            "email": "inactive@acme.com",
            "full_name": "Inactive",
            "password": hash_password("OldPassword@123"),
            "role": "recruiter",
            "is_active": False,
        },
    ])


async def test_forgot_and_reset_password_flow(fake_db, monkeypatch):
    _seed_user_and_smtp(fake_db)
    monkeypatch.setattr(settings, "RATE_LIMITS_ENABLED", False)
    monkeypatch.setattr(settings, "FRONTEND_URL", "https://app.hirelogics.test")

    sent_emails = []

    def fake_deliver(config, msg):
        sent_emails.append({
            "to": msg["To"],
            "subject": msg["Subject"],
            "html": msg.get_body(preferencelist=("html",)).get_content(),
        })

    monkeypatch.setattr(mailer, "_deliver_smtp", fake_deliver)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        # Unknown & inactive emails return identical 200 without creating tokens or sending mail
        r_unknown = await client.post("/api/v1/auth/forgot-password", json={"email": "nobody@acme.com"})
        r_inactive = await client.post("/api/v1/auth/forgot-password", json={"email": "inactive@acme.com"})
        assert r_unknown.status_code == 200
        assert r_inactive.status_code == 200
        assert r_unknown.json()["message"] == r_inactive.json()["message"]
        assert fake_db[PASSWORD_RESETS_COLLECTION].docs == []
        assert sent_emails == []

        # Active user gets a reset email; only SHA-256 hash stored
        r_active = await client.post("/api/v1/auth/forgot-password", json={"email": "alice@acme.com"})
        assert r_active.status_code == 200
        assert r_active.json()["message"] == r_unknown.json()["message"]
        assert len(sent_emails) == 1
        assert sent_emails[0]["to"] == "alice@acme.com"

        match = re.search(r"https://app\.hirelogics\.test/reset-password\?token=([^\s\"'<]+)", sent_emails[0]["html"])
        assert match is not None
        raw_token = match.group(1)

        assert len(fake_db[PASSWORD_RESETS_COLLECTION].docs) == 1
        reset_doc = fake_db[PASSWORD_RESETS_COLLECTION].docs[0]
        assert reset_doc["token_hash"] == hashlib.sha256(raw_token.encode()).hexdigest()
        assert raw_token not in str(reset_doc)
        assert reset_doc["used"] is False

        # Short password rejected by existing validation rules (min_length=6)
        r_short = await client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "123"})
        assert r_short.status_code == 422

        # Valid reset updates password and marks token used
        r_ok = await client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "NewPassword@456"})
        assert r_ok.status_code == 200
        user_doc = next(u for u in fake_db[USERS_COLLECTION].docs if u["id"] == "u-active")
        assert verify_password("NewPassword@456", user_doc["password"])
        assert fake_db[PASSWORD_RESETS_COLLECTION].docs[0]["used"] is True

        # Reusing the same token fails
        r_reuse = await client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "AnotherPassword@1"})
        assert r_reuse.status_code == 400

        # Invalid token fails
        r_bad = await client.post("/api/v1/auth/reset-password", json={"token": "nonexistent-token", "new_password": "NewPassword@789"})
        assert r_bad.status_code == 400

        # Expired token fails
        expired_tok = "expired-token-123"
        fake_db[PASSWORD_RESETS_COLLECTION].docs.append({
            "id": "exp-1",
            "user_id": "u-active",
            "token_hash": hashlib.sha256(expired_tok.encode()).hexdigest(),
            "used": False,
            "expires_at": (utc_now() - timedelta(minutes=1)).isoformat(),
        })
        r_exp = await client.post("/api/v1/auth/reset-password", json={"token": expired_tok, "new_password": "NewPassword@789"})
        assert r_exp.status_code == 400


async def test_forgot_and_reset_password_rate_limited(fake_db, monkeypatch):
    _seed_user_and_smtp(fake_db)
    monkeypatch.setattr(settings, "RATE_LIMITS_ENABLED", True)
    monkeypatch.setattr(mailer, "_deliver_smtp", lambda cfg, msg: None)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        # forgot_password:email allows 10 per 15m -> 11th returns 429
        for _ in range(10):
            r = await client.post("/api/v1/auth/forgot-password", json={"email": "nobody@acme.com"})
            assert r.status_code == 200
        r_limited = await client.post("/api/v1/auth/forgot-password", json={"email": "nobody@acme.com"})
        assert r_limited.status_code == 429

        # reset_password:ip allows 20 per 15m -> 21st returns 429
        for _ in range(20):
            r = await client.post("/api/v1/auth/reset-password", json={"token": "bad", "new_password": "Password@123"})
            assert r.status_code == 400
        r_reset_limited = await client.post(
            "/api/v1/auth/reset-password",
            json={"token": "bad", "new_password": "Password@123"},
        )
        assert r_reset_limited.status_code == 429
