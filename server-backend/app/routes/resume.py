"""
Resume processing routes for uploading PDF/DOC/DOCX files, listing resumes, text extraction, and deletion.
"""

from typing import Optional
from fastapi import APIRouter, Depends, File, Query, UploadFile, status, BackgroundTasks, Body
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.controllers.resume_controller import ResumeController
from app.core.database import get_database
from app.core.dependencies import require_access, get_current_active_user, is_admin_or_staff_user, resolve_user_data_scope
from app.repositories.resume_repository import ResumeRepository
from app.schemas.resume import ResumeUpdateRequest
from app.services.resume_service import ResumeService
from app.utils.enums import UserRole
from app.repositories.resume_log_repository import ResumeLogRepository


_CANDIDATES_ACCESS = require_access("candidates", {
    ("POST", "/api/v1/resumes/prompt-match"): "candidates:view",
    ("GET", "/api/v1/resumes/export"): "candidates:export",
    ("POST", "/api/v1/resumes/{resume_id}/merge"): "candidates:edit",
    ("POST", "/api/v1/resumes/{resume_id}/documents"): "candidates:edit",
    ("POST", "/api/v1/resumes/{resume_id}/profile-picture"): "candidates:edit",
    ("DELETE", "/api/v1/resumes/{resume_id}/profile-picture"): "candidates:edit",
    ("POST", "/api/v1/resumes/{resume_id}/generate-questions"): "interviews:view",
})
router = APIRouter(prefix="/api/v1/resumes", tags=["Resumes"], dependencies=[Depends(_CANDIDATES_ACCESS)])


def is_admin_or_staff(user: dict) -> bool:
    """
    Check if the user has staff privileges (Admin, HR Manager, Interviewer, Recruiter,
    or permission access) to query candidate resumes across the repository.
    """
    return is_admin_or_staff_user(user)


def get_resume_controller(db: AsyncIOMotorDatabase = Depends(get_database)) -> ResumeController:
    """Dependency injector for ResumeController."""
    resume_repo = ResumeRepository(db)
    resume_log_repo = ResumeLogRepository(db)
    resume_service = ResumeService(resume_repo, resume_log_repo=resume_log_repo)
    return ResumeController(resume_service)


@router.post(
    "/upload",
    status_code=status.HTTP_201_CREATED,
    summary="Upload resume file",
    description="Upload a PDF, DOC, or DOCX resume document. Extracts text and stores file metadata.",
)
async def upload_resume(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    resume_source: Optional[str] = Query(None, description="Source of resume upload (e.g. refer, linkdIn, nakuri, indeet, frients, campain)"),
    resume_source_informer_name: Optional[str] = Query(None, description="Name of the person who informed, referred, or sourced the candidate"),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    return await controller.upload_resume(
        user_id=current_user["id"],
        file=file,
        background_tasks=background_tasks,
        resume_source=resume_source,
        resume_source_informer_name=resume_source_informer_name,
        uploaded_by_name=current_user.get("full_name"),
        uploaded_by_email=current_user.get("email"),
    )


@router.get(
    "",
    status_code=status.HTTP_200_OK,
    summary="List user resumes",
    description="Retrieve paginated list of uploaded resumes.",
)
async def list_resumes(
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(10, ge=1, le=500, description="Page size limit"),
    skip: Optional[int] = Query(None, ge=0, description="Optional manual skip offset"),
    search: Optional[str] = Query(None, description="Search term for name, email, role, candidate_id, source"),
    sort_by: Optional[str] = Query(None, description="Sort order: latest, oldest, ai_score, experience_desc, experience_asc, name"),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    calculated_skip = skip if skip is not None else (page - 1) * limit
    is_admin = is_admin_or_staff(current_user)
    return await controller.list_resumes(current_user["id"], skip=calculated_skip, limit=limit, page=page, search=search, is_admin=is_admin, sort_by=sort_by)


@router.get(
    "/categories",
    status_code=status.HTTP_200_OK,
    summary="Categories already given to resumes",
    description="Distinct resume categories, used to suggest values when categorising a profile.",
)
async def list_resume_categories(
    current_user: dict = Depends(get_current_active_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    from app.utils.response import success_response

    data = await ResumeRepository(db).distinct_categories()
    return success_response(data=data, message="Categories retrieved successfully.")


@router.get(
    "/match",
    status_code=status.HTTP_200_OK,
    summary="Match and filter resumes by criteria",
    description="Filter user resumes by name, email, role, experience, job title, location, employment type, and required skills.",
)
async def match_resumes(
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(10, ge=1, le=500, description="Page size limit"),
    skip: Optional[int] = Query(None, ge=0, description="Optional manual skip offset"),
    search: Optional[str] = Query(None, description="Global search term across name, email, role, experience"),
    name: Optional[str] = Query(None, description="Filter candidate by name"),
    email: Optional[str] = Query(None, description="Filter candidate by email"),
    role: Optional[str] = Query(None, description="Filter candidate by role or designation"),
    experience: Optional[float] = Query(None, ge=0, description="Filter candidate by minimum years of experience"),
    job_title: list[str] = Query(None, description="Job title or role keyword filter"),
    min_experience: float = Query(None, ge=0, description="Minimum total years of experience"),
    max_experience: float = Query(None, ge=0, description="Maximum total years of experience"),
    location: list[str] = Query(None, description="Preferred location or city filter"),
    employment_type: list[str] = Query(None, description="Employment type (e.g. Full Time, Part Time, Contract)"),
    year_of_passing: list[str] = Query(None, description="Year of passing graduation filter"),
    skills: list[str] = Query(None, description="List of required skills"),
    keywords: list[str] = Query(None, description="List of keywords to search in full resume text"),
    skill_mode: str = Query("any", pattern="^(any|all)$", description="'all' = candidate must have every skill; 'any' = at least one"),
    sort_by: Optional[str] = Query(None, description="Sort order: latest, oldest, ai_score, experience_desc, experience_asc, name"),
    stage: Optional[str] = Query(None, description="Hiring stage: Screening, Interviewing, Offer, Hired, Closed"),
    company_id: Optional[str] = Query(None, max_length=64, description="Company applied to from the careers page; 'none' for resumes with no company"),
    attention: Optional[str] = Query(None, description="Dashboard quick filter: unreviewed, low_confidence, stuck, selected"),
    stuck_days: int = Query(7, ge=1, le=90, description="Threshold in days for attention=stuck"),
    source: Optional[str] = Query(None, description="Grouped candidate source channel (Job Portals, Social & Professional, Careers Website, Referrals & Events, Agencies & Vendors, Direct & Email)"),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    calculated_skip = skip if skip is not None else (page - 1) * limit
    is_admin = is_admin_or_staff(current_user)
    return await controller.filter_resumes(
        user_id=current_user["id"],
        job_title=job_title,
        min_experience=min_experience,
        max_experience=max_experience,
        location=location,
        employment_type=employment_type,
        year_of_passing=year_of_passing,
        skills=skills,
        keywords=keywords,
        search=search,
        name=name,
        email=email,
        role=role,
        experience=experience,
        skip=calculated_skip,
        limit=limit,
        page=page,
        is_admin=is_admin,
        skill_mode=skill_mode,
        sort_by=sort_by,
        stage=stage,
        company_id=company_id,
        attention=attention,
        stuck_days=stuck_days,
        source=source,
    )


class PromptMatchRequest(BaseModel):
    prompt: Optional[str] = None
    plan: Optional[dict] = None
    page: int = 1
    limit: int = 25
    rerank: bool = False
    meaning: bool = True    # phase 3, per search; only used when the admin switch is on
    company_id: Optional[str] = Field(default=None, max_length=64)  # company applied to; "none" for no company


@router.post(
    "/prompt-match",
    status_code=status.HTTP_200_OK,
    summary="Find candidates from a written request or job description",
    description=(
        "JD Match prompt mode. Send `prompt` (a request or a pasted job description, up to 15,000 characters) "
        "and the AI turns it into a search plan once (cached for 24 hours). Send `plan` instead, for example after "
        "the recruiter edits the filters, to search again without calling the AI. Candidates come back best match "
        "first, each with `match.match_score` (0-100), matched and missing skills. With `rerank: true` the AI also "
        "scores the top 25 against the request (cached 24 hours): their `match_score` becomes 70% code score + "
        "30% AI fit score, with `why` and `gaps` lines. If the AI fails, the code ranking is returned with a note."
    ),
)
async def prompt_match(
    body: PromptMatchRequest,
    current_user: dict = Depends(get_current_active_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    from app.services.prompt_match_service import PromptMatchService
    from app.utils.response import success_response

    resume_repo = ResumeRepository(db)
    service = PromptMatchService(resume_repo, ResumeService(resume_repo, resume_log_repo=ResumeLogRepository(db)))
    data = await service.search(
        prompt=body.prompt, plan=body.plan, user_id=current_user["id"], is_admin=is_admin_or_staff(current_user),
        page=max(1, body.page), limit=min(max(1, body.limit), 100), rerank=body.rerank,
        meaning=body.meaning, company_id=body.company_id,
    )
    return success_response(data=data, message="Matched candidates retrieved successfully.")


@router.get(
    "/parsed-summary",
    status_code=status.HTTP_200_OK,
    summary="Parsed Resume Summary",
    description="Returns only parsed resume fields for dashboard/list view.",
)
async def parsed_resume_summary(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.parsed_resume_summary(
        user_id=current_user["id"],
        skip=skip,
        limit=limit,
        is_admin=is_admin,
    )


@router.get(
    "/export",
    status_code=status.HTTP_200_OK,
    summary="Export candidate database records and resume files",
    description="Export candidate dataset containing all resume.py fields as a downloadable CSV report or ZIP archive with S3 resume files.",
)
async def export_resumes(
    format: str = Query("csv", description="Export format: 'csv' or 'zip'"),
    search: Optional[str] = Query(None, description="Search filter"),
    name: Optional[str] = Query(None, description="Name filter"),
    email: Optional[str] = Query(None, description="Email filter"),
    role: Optional[str] = Query(None, description="Role filter"),
    candidate_ids: Optional[str] = Query(None, description="Comma-separated candidate ids: export only these"),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    is_admin = is_admin_or_staff(current_user)
    # Hiring managers and interviewers only export the candidates they can see; a selection narrows it further.
    allowed = None
    scope = await resolve_user_data_scope(db, current_user)
    if scope.scoped:
        allowed = set(scope.candidate_ids)
    if candidate_ids:
        chosen = {c.strip() for c in candidate_ids.split(",") if c.strip()}
        allowed = chosen if allowed is None else allowed & chosen
    return await controller.export_resumes(
        user_id=current_user["id"],
        export_format=format,
        search=search,
        name=name,
        email=email,
        role=role,
        is_admin=is_admin,
        allowed_candidate_ids=allowed,
    )



@router.get(
    "/{resume_id}",
    status_code=status.HTTP_200_OK,
    summary="Get resume details",
    description="Retrieve metadata for specific resume by ID.",
)
async def get_resume(
    resume_id: str,
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.get_resume(resume_id, current_user["id"], is_admin=is_admin)


@router.put(
    "/{resume_id}",
    status_code=status.HTTP_200_OK,
    summary="Update resume details and record HR update",
    description="Update resume parsed fields and append an HR evaluation update without modifying original AI baseline values.",
)
async def update_resume(
    resume_id: str,
    update_payload: ResumeUpdateRequest,
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.update_resume(resume_id, update_payload, current_user["id"], is_admin=is_admin)


@router.get(
    "/{resume_id}/extract",
    status_code=status.HTTP_200_OK,
    summary="Extract text for AI parsing",
    description="Retrieve extracted resume text formatted and ready for AI LLM parsing.",
)
async def extract_text(
    resume_id: str,
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.extract_text(resume_id, current_user["id"], is_admin=is_admin)


@router.delete(
    "/{resume_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete resume",
    description="Delete resume metadata from database and purge associated file from disk.",
)
async def delete_resume(
    resume_id: str,
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.delete_resume(resume_id, current_user["id"], is_admin=is_admin)


@router.post(
    "/{resume_id}/merge",
    status_code=status.HTTP_200_OK,
    summary="Merge duplicate resume",
    description="Merge newly uploaded resume into an existing candidate profile.",
)
async def merge_resume(
    resume_id: str,
    existing_resume_id: str = Query(..., description="ID of the existing resume to update"),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.merge_resume(resume_id, existing_resume_id, current_user["id"], is_admin=is_admin)


@router.post(
    "/{resume_id}/documents",
    status_code=status.HTTP_201_CREATED,
    summary="Add auxiliary document",
    description="Upload an additional document (Cover Letter, ID, etc) to a candidate profile.",
)
async def add_document(
    resume_id: str,
    file: UploadFile = File(...),
    doc_type: str = Query(..., description="Type of document (e.g. Cover Letter, Certification, ID)"),
    doc_title: Optional[str] = Query(None, description="Optional title for the document"),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.add_document(resume_id, file, doc_type, current_user["id"], doc_title=doc_title, is_admin=is_admin)


@router.post(
    "/{resume_id}/profile-picture",
    summary="Upload candidate profile picture",
    description="Upload or replace the profile picture (JPG, PNG, or WEBP up to 5 MB) of a candidate profile.",
)
async def upload_profile_picture(
    resume_id: str,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.upload_profile_picture(resume_id, file, current_user["id"], is_admin=is_admin)


@router.delete(
    "/{resume_id}/profile-picture",
    summary="Remove candidate profile picture",
    description="Remove the profile picture from a candidate profile.",
)
async def remove_profile_picture(
    resume_id: str,
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.remove_profile_picture(resume_id, current_user["id"], is_admin=is_admin)


@router.get(
    "/{resume_id}/logs",
    status_code=status.HTTP_200_OK,
    summary="Get resume version logs",
    description="Retrieve version backup history snapshots saved for a resume before updates occurred.",
)
async def get_resume_logs(
    resume_id: str,
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.get_resume_logs(resume_id, current_user["id"], is_admin=is_admin)

class GenerateQuestionsReq(BaseModel):
    round_skills: Optional[list[str]] = None
    round_categories: Optional[list[str]] = None
    existing_questions: Optional[str] = None

@router.post(
    "/{resume_id}/generate-questions",
    status_code=status.HTTP_200_OK,
    summary="Generate Interview Questions",
    description="Generate Technical, Behavioral, and Domain questions using AI based on resume data."
)
async def generate_interview_questions(
    resume_id: str,
    request: GenerateQuestionsReq = Body(default_factory=GenerateQuestionsReq),
    current_user: dict = Depends(get_current_active_user),
    controller: ResumeController = Depends(get_resume_controller),
):
    is_admin = is_admin_or_staff(current_user)
    return await controller.generate_interview_questions(resume_id, current_user["id"], round_skills=request.round_skills, round_categories=request.round_categories, existing_questions=request.existing_questions, is_admin=is_admin)

