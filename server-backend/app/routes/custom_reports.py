"""
Custom Reports & Saved Reports routes (Screen 20 — Custom Reports Tab).
Uses the same reports:view permission model as the existing analytics routes.
"""

from typing import Any, Dict, List, Literal, Optional
from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from app.core.dependencies import can, get_current_active_user, require_access
from app.core.exceptions import AuthorizationError
from app.schemas.common import ApiResponse
from app.services.custom_report_service import CustomReportService

_REPORTS_ACCESS = require_access("reports", {
    ("POST", "/api/v1/analytics/custom-report"): "reports:view",
    ("GET", "/api/v1/analytics/saved-reports"): "reports:view",
    ("POST", "/api/v1/analytics/saved-reports"): "reports:view",
    ("DELETE", "/api/v1/analytics/saved-reports/{report_id}"): "reports:view",
})
router = APIRouter(prefix="/api/v1/analytics", tags=["Analytics"], dependencies=[Depends(_REPORTS_ACCESS)])

_custom_report_service = CustomReportService()


def get_custom_report_service() -> CustomReportService:
    return _custom_report_service


def _require_reports_view(current_user: dict) -> None:
    role = str(current_user.get("role", "")).lower()
    perms = current_user.get("permissions") or []
    if role not in ("admin", "superadmin") and not (
        can(current_user, "reports:view") or "reports" in perms or "analytics" in perms
    ):
        raise AuthorizationError("You do not have permission to view recruitment reports (reports:view required).")


class CustomReportFilters(BaseModel):
    department: Optional[str] = None
    job_id: Optional[str] = None
    recruiter_id: Optional[str] = None


class CustomReportRequest(BaseModel):
    dimension: Literal["stage", "source", "department", "job", "recruiter", "month"]
    metric: Literal["applications", "hires", "interviews"]
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    filters: Optional[CustomReportFilters] = None


class SavedReportCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    config: CustomReportRequest


@router.post("/custom-report", response_model=ApiResponse[Dict[str, Any]])
async def run_custom_report(
    payload: CustomReportRequest,
    current_user: dict = Depends(get_current_active_user),
    service: CustomReportService = Depends(get_custom_report_service),
):
    _require_reports_view(current_user)
    data = await service.run_custom_report(
        dimension=payload.dimension,
        metric=payload.metric,
        date_from=payload.date_from,
        date_to=payload.date_to,
        filters=payload.filters.model_dump() if payload.filters else None,
    )
    return ApiResponse(success=True, message="Custom report generated", data=data)


@router.get("/saved-reports", response_model=ApiResponse[List[Dict[str, Any]]])
async def list_saved_reports(
    current_user: dict = Depends(get_current_active_user),
    service: CustomReportService = Depends(get_custom_report_service),
):
    _require_reports_view(current_user)
    data = await service.list_saved_reports()
    return ApiResponse(success=True, message="Saved reports retrieved", data=data)


@router.post("/saved-reports", response_model=ApiResponse[Dict[str, Any]], status_code=status.HTTP_201_CREATED)
async def create_saved_report(
    payload: SavedReportCreateRequest,
    current_user: dict = Depends(get_current_active_user),
    service: CustomReportService = Depends(get_custom_report_service),
):
    _require_reports_view(current_user)
    data = await service.create_saved_report(
        name=payload.name,
        config=payload.config.model_dump(),
        actor=current_user,
    )
    return ApiResponse(success=True, message="Saved report created", data=data)


@router.delete("/saved-reports/{report_id}", response_model=ApiResponse[Dict[str, bool]])
async def delete_saved_report(
    report_id: str,
    current_user: dict = Depends(get_current_active_user),
    service: CustomReportService = Depends(get_custom_report_service),
):
    _require_reports_view(current_user)
    data = await service.delete_saved_report(report_id, current_user)
    return ApiResponse(success=True, message="Saved report deleted", data=data)
