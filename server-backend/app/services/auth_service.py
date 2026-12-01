"""
Authentication service handling user registration, login authentication, token refresh, and password updates.
"""

import hashlib
import html
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from loguru import logger
from app.core.config import settings
from app.core.exceptions import AuthenticationError, AuthorizationError, AppException, BadRequestError, NotFoundError
from app.core.tenant import company_scope, system_scope
from app.models.company import DEFAULT_COMPANY_ID, email_domain
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_jwt_token,
    hash_password,
    verify_password,
)
from app.models.user import UserDocument
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse
from app.schemas.user import ChangePasswordRequest, UserResponse
from app.utils.constants import (
    COMPANIES_COLLECTION,
    ERROR_INVALID_CREDENTIALS,
    ERROR_USER_EXISTS,
    PASSWORD_RESETS_COLLECTION,
    USERS_COLLECTION,
)
from app.utils.helpers import generate_uuid, utc_now

PASSWORD_RESET_TTL_MINUTES = 30


def _hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class AuthService:
    """Service containing authentication business logic."""

    def __init__(self, user_repo: UserRepository):
        self.user_repo = user_repo

    async def _company(self, company_id: str):
        return await self.user_repo.db[COMPANIES_COLLECTION].find_one({"id": company_id})

    def _issue_tokens(
        self,
        user: dict,
        company_id: Optional[str] = None,
        expires_minutes: Optional[int] = None,
    ) -> TokenResponse:
        """A super admin's token carries the company they are working in."""
        claims = {"company_id": company_id} if company_id else {}
        ttl = expires_minutes if expires_minutes and expires_minutes > 0 else settings.ACCESS_TOKEN_EXPIRE_MINUTES
        return TokenResponse(
            access_token=create_access_token(
                subject=user["id"],
                expires_delta=timedelta(minutes=ttl),
                extra_claims={"role": user["role"], **claims},
            ),
            refresh_token=create_refresh_token(subject=user["id"], extra_claims=claims or None),
            token_type="Bearer",
            expires_in_minutes=ttl,
        )

    async def _issue_tokens_with_platform_ttl(
        self, user: dict, company_id: Optional[str] = None
    ) -> TokenResponse:
        from app.services.branding_service import get_session_timeout_minutes
        ttl = await get_session_timeout_minutes(self.user_repo.db)
        return self._issue_tokens(user, company_id=company_id, expires_minutes=ttl)

    async def _issue_mfa_token(self, user: dict) -> str:
        """Temporary 5-minute token to complete MFA (or first-time MFA setup). It works once: the nonce it
        carries is stored on the user and cleared when sign-in completes, and a newer sign-in replaces it."""
        nonce = secrets.token_urlsafe(16)
        with system_scope():
            await self.user_repo.db[USERS_COLLECTION].update_one({"id": user["id"]}, {"$set": {"mfa_login_nonce": nonce}})
        return create_access_token(
            subject=user["id"],
            expires_delta=timedelta(minutes=5),
            extra_claims={"type": "mfa_pending", "email": user["email"], "nonce": nonce},
        )

    async def _mfa_pending_user(self, mfa_token: str) -> dict:
        """The user an unused, unexpired MFA sign-in token belongs to."""
        try:
            payload = decode_jwt_token(mfa_token)
        except Exception:
            raise AuthenticationError("Your sign-in has expired. Please sign in again.")
        if payload.get("type") != "mfa_pending" or not payload.get("sub") or not payload.get("nonce"):
            raise AuthenticationError("Invalid MFA verification token.")
        with system_scope():
            user = await self.user_repo.get_by_id(str(payload["sub"]))
        if not user or not user.get("is_active", True) or user.get("is_deleted"):
            raise AuthenticationError("User account is invalid or inactive.")
        if not secrets.compare_digest(str(user.get("mfa_login_nonce") or ""), str(payload["nonce"])):
            raise AuthenticationError("This sign-in has already been used or replaced. Please sign in again.")
        return user

    async def _finish_mfa_sign_in(self, user: dict) -> TokenResponse:
        with system_scope():
            await self.user_repo.db[USERS_COLLECTION].update_one(
                {"id": user["id"]},
                {"$set": {"last_login_at": utc_now().isoformat()}, "$unset": {"mfa_login_nonce": ""}},
            )
        return await self._issue_tokens_with_platform_ttl(user)

    async def _check_company_open(self, user: dict) -> None:
        if str(user.get("role", "")).lower() == "superadmin":
            return
        company = await self._company(user.get("company_id") or DEFAULT_COMPANY_ID)
        if not company or company.get("is_active") is False:
            raise AuthenticationError("Your company's workspace has been turned off. Please contact support.")

    async def register_user(self, payload: RegisterRequest) -> UserResponse:
        """
        Self sign-up is only for a company that lists its email domains: someone at @abc.com joins ABC's
        workspace, switched off until ABC's administrator turns the account on. Everyone else is added
        by their company's administrator.
        """
        email = payload.email.strip().lower()

        with system_scope():
            if await self.user_repo.get_by_email(email):
                raise AppException(ERROR_USER_EXISTS, status_code=400)
            companies = await self.user_repo.db[COMPANIES_COLLECTION].find(
                {"email_domains": email_domain(email), "is_active": {"$ne": False}}
            ).to_list(length=2)
        if len(companies) != 1:
            raise AuthorizationError("Please ask your company's administrator to create your account.")

        user_doc = UserDocument(
            full_name=payload.full_name,
            email=email,
            password=hash_password(payload.password),
            is_active=False,
        )
        with company_scope(companies[0]["id"]):
            created = await self.user_repo.create(user_doc.to_dict())
        logger.info(f"Registered new user account '{email}' for company '{companies[0]['name']}' (waiting for approval)")
        return UserResponse.model_validate(created)

    async def authenticate_user(self, payload: LoginRequest) -> TokenResponse:
        """Authenticate user credentials and issue JWT Access and Refresh tokens."""
        email = payload.email.strip().lower()
        user = await self.user_repo.get_by_email(email)

        if not user or not verify_password(payload.password, user["password"]):
            logger.warning(f"Failed login attempt for email: '{email}'")
            raise AuthenticationError(ERROR_INVALID_CREDENTIALS)

        if not user.get("is_active", True):
            raise AuthenticationError("User account is deactivated.")
        await self._check_company_open(user)
        await self._check_login_page(user, payload.company)

        # Check MFA requirement
        from app.services.mfa_service import MfaService
        from app.services.branding_service import BrandingService
        mfa_svc = MfaService(self.user_repo.db)
        with system_scope():
            company = await self.user_repo.db[COMPANIES_COLLECTION].find_one({"id": user.get("company_id")}) if user.get("company_id") else None
        platform_settings = await BrandingService(self.user_repo.db).platform_settings()

        if mfa_svc.is_mfa_required(user, company, platform_settings):
            mfa_token = await self._issue_mfa_token(user)
            logger.info(f"MFA required for user '{email}'")
            return TokenResponse(
                access_token=None,
                refresh_token=None,
                mfa_required=True,
                mfa_enrolled=bool(user.get("mfa_enabled")),
                mfa_token=mfa_token,
                email=user["email"],
            )

        try:
            await self.user_repo.collection.update_one({"id": user["id"]}, {"$set": {"last_login_at": utc_now().isoformat()}})
        except Exception:  # never block a sign-in over this
            logger.warning("Could not record last sign-in for %s", user.get("id"))
        logger.info(f"User '{email}' logged in successfully.")
        return await self._issue_tokens_with_platform_ttl(user)

    async def verify_mfa_login(self, mfa_token: str, code: str) -> TokenResponse:
        """Verify TOTP code or backup code and issue full tokens. 5 wrong codes pause MFA for 15 minutes."""
        from app.services.mfa_service import MfaService
        user = await self._mfa_pending_user(mfa_token)
        mfa_svc = MfaService(self.user_repo.db)
        if not user.get("mfa_secret"):
            raise AuthenticationError("Set up two-factor sign-in first.")
        if mfa_svc.locked_until(user):
            raise AuthenticationError("Too many wrong codes. Wait 15 minutes, then sign in again.")
        is_valid, method = await mfa_svc.verify_user_code(user, code)
        await mfa_svc.record_attempt(user, is_valid)
        if not is_valid:
            if method == "reused":
                raise AuthenticationError("That code has already been used. Wait for the next code in your app.")
            raise AuthenticationError("Invalid authentication code. Check your authenticator app or backup codes.")
        logger.info(f"User '{user.get('email')}' completed MFA verification via {method}.")
        return await self._finish_mfa_sign_in(user)

    async def start_mfa_setup(self, mfa_token: str) -> dict:
        """First-time MFA setup during sign-in (MFA is required but the account has no authenticator yet)."""
        from app.services.mfa_service import MfaService
        user = await self._mfa_pending_user(mfa_token)
        if user.get("mfa_secret"):
            raise AuthenticationError("Two-factor sign-in is already set up. Enter a code from your app.")
        return await MfaService(self.user_repo.db).start_enrolment(user["id"], user.get("email", ""))

    async def confirm_mfa_setup(self, mfa_token: str, code: str) -> TokenResponse:
        """Finish first-time setup with the first code from the app, then complete sign-in."""
        from app.services.mfa_service import MfaService
        user = await self._mfa_pending_user(mfa_token)
        if user.get("mfa_secret"):
            raise AuthenticationError("Two-factor sign-in is already set up. Enter a code from your app.")
        await MfaService(self.user_repo.db).confirm_enrolment(user["id"], code)
        logger.info(f"User '{user.get('email')}' set up MFA during sign-in.")
        return await self._finish_mfa_sign_in(user)

    async def _check_login_page(self, user: dict, slug: Optional[str]) -> None:
        """A company's own sign-in page only lets that company's users in (the super admin may use any)."""
        if not slug or str(user.get("role", "")).lower() == "superadmin":
            return
        with system_scope():
            company = await self.user_repo.db[COMPANIES_COLLECTION].find_one({"slug": slug.strip().lower()})
        if not company:
            return  # unknown page address: treat it as the platform sign-in page
        if (user.get("company_id") or DEFAULT_COMPANY_ID) != company["id"]:
            raise AuthenticationError(f"This account doesn't belong to {company.get('name', 'this company')}. Use your own company's sign-in page.")

    async def refresh_tokens(self, refresh_token_str: str) -> TokenResponse:
        """Issue new access & refresh token pair using valid refresh token."""
        payload = decode_jwt_token(refresh_token_str)
        if payload.get("type") != "refresh":
            raise AuthenticationError("Invalid token type. Refresh token required.")

        user_id = payload.get("sub")
        if not user_id:
            raise AuthenticationError("Invalid token subject.")

        with system_scope():
            user = await self.user_repo.get_by_id(str(user_id))
        if not user or not user.get("is_active", True) or user.get("is_deleted"):
            raise AuthenticationError("User account is invalid or inactive.")
        await self._check_company_open(user)

        company_id = payload.get("company_id") if str(user.get("role", "")).lower() == "superadmin" else None
        return await self._issue_tokens_with_platform_ttl(user, company_id)

    async def switch_company(self, user: dict, company_id: str) -> TokenResponse:
        """Super admin only: new tokens that open another company's workspace."""
        if not user.get("is_superadmin"):
            raise AuthorizationError("Only the platform super admin can switch company.")
        if not await self._company(company_id):
            raise NotFoundError("Company not found.")
        home = user.get("home_company_id") or DEFAULT_COMPANY_ID
        return await self._issue_tokens_with_platform_ttl(user, None if company_id == home else company_id)

    async def change_password(self, user_id: str, payload: ChangePasswordRequest) -> bool:
        """Update password for authenticated user."""
        with system_scope():
            user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise AuthenticationError("User not found.")

        if not verify_password(payload.old_password, user["password"]):
            raise AppException("Old password is incorrect.", status_code=400)

        hashed_pwd = hash_password(payload.new_password)
        with system_scope():
            await self.user_repo.update_password(user_id, hashed_pwd, utc_now().isoformat())
        logger.info(f"Password changed successfully for user_id '{user_id}'")
        return True

    async def forgot_password(self, email: str) -> None:
        """
        Create a single-use password reset token (SHA-256 hashed, 30-min expiry) for an active user
        and email the reset link via their company's SMTP settings. Never leaks whether the email exists.
        """
        from app.services.mailer import send_company_email

        norm_email = (email or "").strip().lower()
        if not norm_email:
            return
        user = await self.user_repo.get_by_email(norm_email)
        if not user or not user.get("is_active", True) or user.get("is_deleted"):
            return

        token = secrets.token_urlsafe(32)
        token_hash = _hash_reset_token(token)
        now = utc_now()
        company_id = user.get("company_id") or DEFAULT_COMPANY_ID
        reset_doc = {
            "id": generate_uuid(),
            "user_id": user["id"],
            "email": user["email"],
            "company_id": company_id,
            "token_hash": token_hash,
            "used": False,
            "used_at": None,
            "created_at": now.isoformat(),
            "expires_at": (now + timedelta(minutes=PASSWORD_RESET_TTL_MINUTES)).isoformat(),
        }
        with system_scope():
            await self.user_repo.db[PASSWORD_RESETS_COLLECTION].insert_one(reset_doc)

        base_url = (getattr(settings, "FRONTEND_URL", "http://localhost:5173") or "http://localhost:5173").rstrip("/")
        reset_link = f"{base_url}/reset-password?token={token}"
        try:
            await send_company_email(
                self.user_repo.db,
                to_emails=[user["email"]],
                subject="Reset your password",
                html_body=(
                    f"<p>Hello {html.escape(user.get('full_name') or '')},</p>"
                    "<p>We received a request to reset your password. Use the button below to choose a new password.</p>"
                    f"<p>This link is single-use and expires in {PASSWORD_RESET_TTL_MINUTES} minutes. "
                    "If you did not request a password reset, you can safely ignore this email.</p>"
                ),
                text_body=(
                    f"Reset your password using this link (expires in {PASSWORD_RESET_TTL_MINUTES} minutes):\n"
                    f"{reset_link}\n"
                ),
                company_id=company_id,
                button={"label": "Reset Password", "url": reset_link},
                template_name="password_reset",
            )
        except Exception as exc:
            logger.warning(f"Password reset email failed for user '{user['id']}': {exc}")

    async def reset_password(self, token: str, new_password: str) -> bool:
        """Validate single-use reset token (hash, expiry, unused) and update user password."""
        clean_token = (token or "").strip()
        if not clean_token:
            raise BadRequestError("Invalid or expired password reset link.")

        token_hash = _hash_reset_token(clean_token)
        with system_scope():
            col = self.user_repo.db[PASSWORD_RESETS_COLLECTION]
            record = await col.find_one({"token_hash": token_hash})
            if not record:
                raise BadRequestError("Invalid or expired password reset link.")
            if record.get("used"):
                raise BadRequestError("This password reset link has already been used.")
            try:
                expires_dt = datetime.fromisoformat(str(record.get("expires_at") or "").replace("Z", "+00:00"))
                if expires_dt.tzinfo is None:
                    expires_dt = expires_dt.replace(tzinfo=timezone.utc)
            except Exception:
                raise BadRequestError("Invalid or expired password reset link.")
            if utc_now() > expires_dt:
                raise BadRequestError("This password reset link has expired.")

            user = await self.user_repo.get_by_id(record["user_id"])
            if not user or user.get("is_deleted") or not user.get("is_active", True):
                raise BadRequestError("Invalid or expired password reset link.")

            now_iso = utc_now().isoformat()
            res = await col.update_one(
                {"id": record["id"], "used": {"$ne": True}},
                {"$set": {"used": True, "used_at": now_iso}},
            )
            if getattr(res, "modified_count", 0) != 1:
                raise BadRequestError("This password reset link has already been used.")
            await self.user_repo.update_password(user["id"], hash_password(new_password), now_iso)
        logger.info(f"Password reset successfully for user_id '{user['id']}'")
        return True
