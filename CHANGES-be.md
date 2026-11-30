# Backend Changes (`CHANGES-be.md`)

All changes stay strictly under `server-backend/` and do not touch `server-backend/app/routes/analytics.py`, `server-backend/app/routes/evaluation.py`, or `src/`.

## 1. Real dashboard numbers (`AnalyticsService`)
- **`server-backend/app/services/analytics_service.py`**
  - Removed hardcoded funnel multipliers (`0.638`, `0.225`, `0.692`, `0.222`), fallback time-to-hire values (`24.0` / `22.0`), fixed `avg_time_to_hire.change_pct` (`-18.2`), `hires_prev = int(hires_cur * 0.8)`, and `active_companies_prev = total_companies_prev - 1`.
  - Added `_build_funnel()` to compute reached-or-passed stage counts from `job_applications` in the active date window (missing `stage_id` counts as `applied`; `rejected`/`withdrawn` count up to `applied`), preserving the existing 5-stage response shape.
  - Computed `avg_time_to_hire` (mean, median, and period-over-period `change_pct`) from `submitted_at` to `hired_at` in current vs. previous windows (returning `0.0` when there is no previous data), and queried real previous-window counts for `hires` and `active_companies`.

## 2. Candidate status tracking page
- **`server-backend/app/services/ats_operations_service.py`**
  - Updated `_public_tracking_status()` projection to include `parsed_data.full_name` and `candidate_ref`, and resolved `candidate_first_name` in order `parsed_data.full_name` -> `parsed_data.name` -> `candidate_name` (first word only).
  - Resolved `current_stage` from the newest `job_application` matching `resume_id` or `candidate_id` (`candidate_ref` / `candidate_id`), using its `stage_name` or the workflow stage label for its `stage_id`, falling back to the legacy resume/interview stage logic only when no application exists.

## 3. Resilient `InterviewResponse` list serialization
- **`server-backend/app/services/interview_service.py`**
  - Added `_sanitize_interview_doc()` and `_build_interview_responses()` used by `filter_interviews()` and `get_candidate_history()`.
  - Panel entries missing `interviewer_name` fall back to `name`, `evaluator_name`, or `interviewer_email`, and are dropped if none is present.
  - Rows that still fail `InterviewResponse` validation log a warning with their record ID and are skipped instead of failing the list/calendar/history response.

## 4. Scope interviews for interviewers and hiring managers
- **`server-backend/app/core/dependencies.py`**
  - Added `should_scope_interviews_to_self(user)`: returns `True` for `interviewer`, and for `hiring_manager` unless granted `interviews:view_all` or `interviews:edit`. Unchanged for admin, HR, and recruiter roles.
- **`server-backend/app/repositories/interview_repository.py`**, **`app/controllers/interview_controller.py`**, **`app/routes/interview.py`**
  - Enforced `assigned_user_id` filtering on `GET /api/v1/interviews` and `GET /api/v1/interviews/candidate/{candidate_id}/history` across `interviewer_id`, `evaluator_user_id`, `interviewers.interviewer_id`, and `interviewers.evaluator_user_id`.
- **`server-backend/app/services/dashboard_service.py`**, **`app/controllers/dashboard_controller.py`**, **`app/routes/dashboard.py`**
  - Scoped `GET /api/v1/dashboard/upcoming-interviews` (and `upcomingInterviews` in `/api/v1/dashboard/metrics`) with `assigned_user_id` and per-user cache key when `should_scope_interviews_to_self` applies.
- **`server-backend/tests/fake_mongo.py`**
  - Updated dot-notation matching to traverse list elements (e.g., `interviewers.interviewer_id`) to match MongoDB behaviour.

## 5. Default 7 evaluation criteria from day one
- **`server-backend/app/services/evaluation_service.py`**
  - Added `DEFAULT_EVALUATION_CRITERIA` (the 7 competencies with weights summing to 100), `default_evaluation_form_doc()`, and idempotent `ensure_default_evaluation_form()`.
  - Updated `EvaluationService.list_forms()` to lazily create and return the company default form the first time criteria are read for a company that has none.
- **`server-backend/app/services/job_opening_service.py`**, **`app/repositories/company_repository.py`**
  - Called `ensure_default_evaluation_form()` when creating a new company (`create_company`) and during default company bootstrap (`bootstrap_companies`).

## 6. Application submit and pipeline stage-move notifications & emails
- **`server-backend/app/services/mailer.py`**
  - Added shared `_deliver_smtp()`, `_load_email_config()`, and `send_company_email()` helper using the company's SMTP settings, skipping silently when no SMTP server is set and logging/returning `False` on delivery failure without raising.
- **`server-backend/app/services/application_service.py`**
  - Updated `ApplicationService.submit()` to email each address in `opening.notify_emails` and, when `send_candidate_confirmation` is true, send a confirmation email to the applicant.
- **`server-backend/app/services/pipeline_service.py`**
  - Updated `PipelineService.move_candidate_stage()` via `_notify_and_email_on_stage_move()` to create in-app notifications for the job's recruiter/owner via `NotificationService` and, for `rejected`, `selected`, or `hired` stages, email the candidate using the company's matching template in `mail_templates` if one exists.

## 7. Scheduled retention purge and truthful system health
- **`server-backend/app/core/config.py`**, **`app/utils/constants.py`**, **`app/core/indexes.py`**
  - Added `RETENTION_PURGE_ENABLED` (default `True`), `JOB_RUNS_COLLECTION = "job_runs"`, and indexes on `job_runs`.
- **`server-backend/app/services/health_service.py`**
  - Added `record_job_run()` and updated `HealthService.get_system_health()` to read each background job's real latest run and failure count from `job_runs`, reporting status `"never run"` when no run has been recorded.
- **`server-backend/app/services/retention_service.py`**, **`app/services/interview_reminders.py`**, **`app/core/lifespan.py`**
  - Added `run_retention_purge_pass()` and daily `start_retention_purge_loop()` guarded by `RETENTION_PURGE_ENABLED`, started in `lifespan` and cancelled on shutdown; recorded runs in `job_runs` for both `data_retention_nightly` and `interview_reminders`.

## 8. Forgot password and reset password
- **`server-backend/app/core/config.py`**, **`app/utils/constants.py`**, **`app/core/indexes.py`**, **`app/core/rate_limit.py`**
  - Added `FRONTEND_URL` (default `"http://localhost:5173"`), `PASSWORD_RESETS_COLLECTION = "password_resets"`, indexes on `password_resets`, and rate-limit rules (`forgot_password:ip`, `forgot_password:email`, `reset_password:ip`).
- **`server-backend/app/schemas/auth.py`**, **`app/services/auth_service.py`**, **`app/controllers/auth_controller.py`**, **`app/routes/auth.py`**
  - Added `POST /api/v1/auth/forgot-password` (always 200 with uniform message; stores only SHA-256 token hash with 30-minute expiry for active users; emails `{FRONTEND_URL}/reset-password?token=...` via company SMTP) and `POST /api/v1/auth/reset-password` (verifies hash, expiry, unused state, and password `min_length=6`; updates password via `hash_password`; marks token used without invalidating anything else), both protected by `rate_limit`.

## 9. Pytest test suites added
- `server-backend/tests/test_dashboard_real_metrics.py`
- `server-backend/tests/test_interviews_resilience_and_scoping.py`
- `server-backend/tests/test_evaluation_criteria_defaults.py`
- `server-backend/tests/test_application_and_pipeline_emails.py`
- `server-backend/tests/test_retention_schedule_and_health.py`
- `server-backend/tests/test_forgot_reset_password.py`

## Notes / Not Run
- Shell/terminal commands are disabled in this session, so `pytest` and `git` were not executed; the reviewer will run the test suite afterwards.
