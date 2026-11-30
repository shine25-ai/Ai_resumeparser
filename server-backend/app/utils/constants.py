"""
Application constants for file limits, MIME types, error strings, and collection names.
"""

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB limit
ALLOWED_MIME_TYPES = {
    "application/pdf": "pdf",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
}

ALLOWED_EXTENSIONS = {"pdf", "doc", "docx"}

MAX_PROFILE_PICTURE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB limit
ALLOWED_IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}

USERS_COLLECTION = "users"
ROLES_COLLECTION = "roles"
RESUMES_COLLECTION = "resumes"
RESUME_LOGS_COLLECTION = "resume_logs"
INTERVIEWS_COLLECTION = "interviews"
SKILLS_EVALUATION_COLLECTION = "skills_evaluations"
INTERVIEW_TYPES_COLLECTION = "interview_types"
COMPANIES_COLLECTION = "companies"
JOB_OPENINGS_COLLECTION = "job_openings"
CAREERS_PAGE_SETTINGS_COLLECTION = "careers_page_settings"
JOB_APPLICATIONS_COLLECTION = "job_applications"
APPLICANT_VERIFICATIONS_COLLECTION = "applicant_verifications"
INTERVIEW_PANELS_COLLECTION = "interview_panels"
EVALUATION_FORMS_COLLECTION = "evaluation_forms"
INTERVIEW_EVALUATIONS_COLLECTION = "interview_evaluations"
CANDIDATES_COLLECTION = "candidates"
CANDIDATE_DOCUMENTS_COLLECTION = "candidate_documents"
WORKFLOWS_COLLECTION = "workflows"
APPLICATION_HISTORY_COLLECTION = "application_history"

ERROR_USER_EXISTS = "User with this email already exists."
ERROR_INVALID_CREDENTIALS = "Invalid email or password."
ERROR_USER_NOT_FOUND = "User not found."
ERROR_ROLE_NOT_FOUND = "Role not found."
ERROR_RESUME_NOT_FOUND = "Resume not found."
ERROR_INTERVIEW_NOT_FOUND = "Interview not found."
ERROR_INTERVIEW_TYPE_NOT_FOUND = "Interview type not found."
ERROR_SKILLS_EVALUATION_NOT_FOUND = "Skills evaluation template not found."
ERROR_UNAUTHORIZED = "Authentication token invalid or expired."
ERROR_FORBIDDEN = "Insufficient privileges for this action."
ERROR_FILE_TOO_LARGE = "File size exceeds maximum limit of 10 MB."
ERROR_INVALID_FILE_TYPE = "Unsupported file format. Only PDF, DOC, and DOCX are allowed."
ERROR_EMPTY_FILE = "Uploaded file is empty."

INTEGRATION_KEYS_COLLECTION = "integration_api_keys"
INTEGRATION_LOGS_COLLECTION = "integration_api_logs"
INTEGRATION_LOG_RETENTION_DAYS = 90
INTEGRATION_KEY_PREFIX = "rp_live_"

MASTERS_COLLECTION = "masters"
AUDIT_LOGS_COLLECTION = "audit_logs"
INTERVIEW_PANELS_COLLECTION = "interview_panels"
EVALUATION_FORMS_COLLECTION = "evaluation_forms"
INTERVIEW_EVALUATIONS_COLLECTION = "interview_evaluations"
CANDIDATE_SKILLS_COLLECTION = "candidate_skills"
NOTIFICATIONS_COLLECTION = "notifications"
NOTIFICATION_LOGS_COLLECTION = "notification_logs"
USAGE_METERS_COLLECTION = "usage_meters"
JOB_RUNS_COLLECTION = "job_runs"
PASSWORD_RESETS_COLLECTION = "password_resets"
