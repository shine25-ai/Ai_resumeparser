# Changes (`feat`)

## Summary of Changes

### Backend
- **`server-backend/app/services/custom_report_service.py`** *(new)*
  - **What:** Added `CustomReportService` computing tenant-scoped custom report rows (`[{label, value}]`) across `dimension` (`stage`, `source`, `department`, `job`, `recruiter`, `month`) and `metric` (`applications`, `hires`, `interviews`) with date bounds and `department`/`job_id`/`recruiter_id` filters, plus `saved_reports` CRUD (`list_saved_reports`, `create_saved_report`, `delete_saved_report`) explicitly scoped by `current_company_id()`.
  - **Why:** Powers Screen 20 Custom Reports with strict company isolation (`company_scope` / `ScopedDatabase`).
- **`server-backend/app/routes/custom_reports.py`** *(new)*
  - **What:** Added `POST /api/v1/analytics/custom-report` and `GET/POST/DELETE /api/v1/analytics/saved-reports` using the same `require_access("reports", ...)` and `reports:view` permission checks as `server-backend/app/routes/analytics.py`.
  - **Why:** Exposes the Custom Reports builder and per-company saved report endpoints.
- **`server-backend/app/main.py`**
  - **What:** Imported and registered `custom_reports_routes.router`.
  - **Why:** Mounts the new custom reports endpoints on the FastAPI application.
- **`server-backend/app/routes/evaluation.py`**
  - **What:** Extended evaluation form create payload to preserve optional criterion `description`, and added `PUT /api/v1/evaluation-forms/{form_id}` and `DELETE /api/v1/evaluation-forms/{form_id}`.
  - **Why:** Allows admins/HR to create, edit, and delete evaluation forms with competency descriptions via the API without modifying `evaluation_service.py` or `schemas/evaluation.py`.
- **`server-backend/tests/test_custom_reports.py`** *(new)*
  - **What:** Added pytest unit tests using `FakeDatabase` and `company_scope` covering custom report dimensions/metrics/filters, invalid date handling, `TenantScopeError` enforcement, and per-company isolation for `saved_reports`.
  - **Why:** Verifies custom report computation and multi-tenant isolation.
- **`server-backend/tests/test_evaluation_forms_routes.py`** *(new)*
  - **What:** Added pytest unit tests using `FakeDatabase` and `company_scope` covering evaluation form creation with criterion descriptions, editing, deletion, and validation errors.
  - **Why:** Verifies the new form-editing route and description persistence.

### Frontend
- **`src/utils/phase8Api.ts`**
  - **What:** Added optional `description` to `EvaluationCriterion`, plus `updateEvaluationForm`, `deleteEvaluationForm`, and `reopenEvaluation`.
  - **Why:** Supports creating/editing evaluation forms with descriptions and reopening submitted evaluations.
- **`src/components/interview/EvaluationFormsBuilder.tsx`** *(new)*
  - **What:** Added the Evaluation Forms builder panel for creating/editing company default, job-level, or job+round evaluation forms with competency name, description, and weight (requiring weights to total 100%).
  - **Why:** Replaces the hardcoded criteria setup with full form management in `InterviewEvaluations.tsx`.
- **`src/pages/InterviewEvaluations.tsx`**
  - **What:** Added the "Evaluation Forms" view for users with `settings:edit` or admin roles, rendered criterion descriptions and dynamic rating scale, added admin "Reopen Evaluation" modal calling `POST /api/v1/interviews/{id}/evaluations/{user_id}/reopen`, and updated `moveToSuggested` to resolve the candidate's application and workflow stage and call `PATCH /api/v1/pipeline/applications/{id}/stage` instead of the legacy `/ats/candidates/{id}/stage` endpoint.
  - **Why:** Wires evaluation form management, admin reopen, and pipeline stage movement.
- **`src/utils/customReportsApi.ts`** *(new)*
  - **What:** Added typed `apiFetch` helpers (`runCustomReport`, `listSavedReports`, `saveCustomReport`, `deleteSavedReport`).
  - **Why:** Connects the Custom Reports UI to the backend endpoints.
- **`src/components/CustomReportsPanel.tsx`** *(new)*
  - **What:** Built the Custom Reports builder (dimension, metric, date range, department/job/recruiter filters), Recharts bar chart, breakdown table, CSV export, and Save / Open / Delete saved reports panel.
  - **Why:** Replaces the "Coming soon" placeholder in `AnalyticsReports.tsx`.
- **`src/pages/AnalyticsReports.tsx`**
  - **What:** Added Department and Recruiter filter dropdowns alongside Job Opening across the standard report tabs (passing both to report fetch and CSV export) and rendered `CustomReportsPanel` in the `custom` tab.
  - **Why:** Exposes backend-supported department/recruiter filtering and custom reporting.
- **`src/utils/skillIntelligenceApi.ts`**
  - **What:** Added optional `verified?: boolean` to `editCandidateSkill` payload type.
  - **Why:** Allows Candidate 360 to pass verification status when editing a candidate skill.
- **`src/pages/Candidate360.tsx`**
  - **What:**
    - Replaced hardcoded `"High"` badges in the Extraction tab with real confidence data (`confidence.fields` / `confidence.level`) or `—` when absent.
    - Removed the stub `"Approve Profile"` toast button (no candidate approval endpoint exists in `server-backend/app/routes/`) and replaced it with `"Mark Application Reviewed"` calling `POST /api/v1/applications/{id}/review` only when a candidate application exists.
    - Upgraded the Skills section with `fetchCandidateSkills`, `editCandidateSkill`, and `recalculateCandidateSkills` (showing class, proficiency, sources, verified status, inline edit, and Recalculate).
    - Added an admin `"Erase candidate data"` action with a confirmation + reason modal calling `POST /api/v1/operations/candidates/{id}/delete-request`.
  - **Why:** Fixes UI-only placeholders and wires Skill Intelligence and GDPR erasure in Candidate 360.
- **`src/components/CompanySettings.tsx`**
  - **What:** Added `"Turn off two-step sign-in"` in the Two-Factor Authentication section with a confirmation step requiring a current authenticator or backup code and calling `POST /api/v1/auth/mfa/disable`.
  - **Why:** Lets users disable voluntary 2FA from Company Settings.

## What Could Not Be Done
- **AI Configuration read-only guard for non-super-admins (`PUT /api/v1/settings/ai`):** The AI Configuration tab lives in `src/components/AIConfiguration.tsx` (rendered by `src/pages/Settings.tsx`), not in `src/components/CompanySettings.tsx`. Because `src/components/AIConfiguration.tsx` is outside the allowed files list, it was not modified.
- **Verification commands:** Shell/terminal execution is disabled in this session, so `pytest`, TypeScript type-checking (`tsc`), and Vite build were not run and should be executed by the reviewer.
