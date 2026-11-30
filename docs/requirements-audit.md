# HireLogics Multi-Tenant Platform — Requirements Audit

Audited against [hirelogics_srs.md](docs/srs/hirelogics_srs.md) (§3.1–§6 and Screens 1–22), all 24 UI mockups (`docs/srs/mockups/image1.png`–`image24.png`), and [multi-tenant-job-portal-plan.md](docs/multi-tenant-job-portal-plan.md).

> **How this was checked.** Drafted by reading the code against `docs/srs/hirelogics_srs.md` and its 24 mockups (images are in `hirelogics.docx`, not in the repo). The top items were then re-checked by hand in the code, and the whole app was run on a demo database (every screen, as every role) while recording the feature video — see "Found while running the app" at the end.

---

## 1. Summary Counts

| Status | Count | Meaning |
|---|---:|---|
| **WIRED** | 125 | UI screen exists, is reachable from nav, calls real backend API, API stores/reads real data |
| **PARTIAL** | 67 | Core screen/API works, but required mockup fields, filters, actions, or triggers are missing |
| **UI ONLY** | 8 | UI exists but uses hardcoded/fallback data, no-op button, broken route, or calls legacy/wrong URL |
| **BACKEND ONLY** | 7 | Backend endpoint exists and works, but no screen calls it |
| **MISSING** | 7 | Neither frontend nor backend implements the requirement |
| **Total** | **214** | All requirements across §3.1–§3.3, Screens 1–22, §4.1–§4.22, §5, and §6 |

---

## 2. Top Gaps to Fix (Ordered by Impact)

1. **Permission enforcement defaults to `"warn"` (`PARTIAL`)** — Server logs missing `<module>:<action>` permissions and lets requests pass; legacy `has_permission()` / `is_admin_or_staff_user()` also allow all active users.
   - **Fix:** Flip `PERMISSIONS_MODE` to `"enforce"` after verifying role grants, and remove the permissive active-user fallback in permission helpers.
   - **Files:** `server-backend/app/core/config.py:50`, `server-backend/app/core/dependencies.py:166-206,258-266`.

2. **Dashboard funnel metrics & time-to-hire use hardcoded constants (`UI ONLY` / `PARTIAL`)** — Super Admin and Company dashboards compute funnel counts using fixed multipliers (`0.638`/`0.225` and `0.692`/`0.222`), fall back to `24.0`/`22.0` days and `-18.2%` trend, and show hardcoded demo numbers when empty.
   - **Fix:** Query actual stage counts from `applications`/`job_applications`, calculate real hire duration deltas, and remove static demo fallback arrays in the UI.
   - **Files:** `server-backend/app/services/analytics_service.py:281-289,488-508`, `src/pages/SuperAdminDashboard.tsx:300-306,467-534`, `src/pages/CompanyDashboard.tsx:140-254,357-407`.

3. **Broken links & dead clicks across dashboards and Interview Calendar (`UI ONLY`)** — Clicking any event or "View" button in `InterviewCalendar` writes to discarded state (`const [, setSelected]`); Super Admin links to 4 non-existent routes (`/users`, `/settings/platform`, `/plans`, `/audit`); Company Dashboard's job links (`/jobs`) open public careers instead of `/job-openings`.
   - **Fix:** Bind `selected` state to a detail modal in `InterviewCalendar`, fix links to `/companies`, `/settings`, `/platform/plans`, `/audit-log`, `/job-openings`, `/database`, and build a platform Users view if needed.
   - **Files:** `src/pages/InterviewCalendar.tsx:91,262,365,482,493`, `src/pages/SuperAdminDashboard.tsx:358,369,391,520`, `src/components/PlatformSettingsView.tsx:468,501`, `src/pages/CompanyDashboard.tsx:106,336,437`.

4. **Candidate Database broken `/users` call + missing columns & bulk actions (`PARTIAL`)** — `CandidateDatabase` calls `apiFetch("/users")` without `${BASE_URL}` (fetching HTML instead of JSON), breaking "Bulk Assign Owner"; lacks Primary/Secondary Skills, Applied Date, Rating columns, AI natural-language search, and bulk schedule/status/email.
   - **Fix:** Use `${BASE_URL}/users`, expose Primary/Secondary skill columns and rating in list/API, and wire bulk stage/email/interview actions.
   - **Files:** `src/pages/CandidateDatabase.tsx:115,916-978`, `server-backend/app/routes/candidates.py:84-119`, `server-backend/app/services/candidate_service.py`.

5. **Candidate 360° Extraction tab has fake `"High"` confidence & no-op `"Approve Profile"` (`UI ONLY` / `PARTIAL`)** — Every extraction row hardcodes a `"High"` badge, fields are read-only, `"Approve Profile"` only shows a toast with no API call, and `skillIntelligenceApi.ts` candidate-skill APIs (`fetchCandidateSkills`, `editCandidateSkill`, `recalculateCandidateSkills`) are never called in Candidate 360°.
   - **Fix:** Wire extraction review/edit/reprocess/approve to `/api/v1/applications/*` or `/candidates/{id}`, render real confidence, and mount a Skills classification/proficiency editor tab on Candidate 360°.
   - **Files:** `src/pages/Candidate360.tsx:622-722`, `src/utils/skillIntelligenceApi.ts`, `server-backend/app/routes/skill_intelligence.py:72-104`.

6. **Background jobs (retention, meter reset, audit rotation) never scheduled & health screen lies (`UI ONLY` / `MISSING`)** — `lifespan.py` only starts `interview_reminders`; `health_service.py` synthesizes `"last_status": "success"` at `now` for 3 cron jobs that never run.
   - **Fix:** Schedule real async loops for retention, monthly AI/storage resets, and audit log cleanup in `lifespan.py`, and report real last-run records from DB.
   - **Files:** `server-backend/app/core/lifespan.py:114-124`, `server-backend/app/services/health_service.py:91-128`.

7. **Duplicate legacy ATS & resume subsystems cause drift (`BACKEND ONLY` / `UI ONLY`)** — Offers (`/ats/offers`), Onboarding (`/ats/onboarding`), Scorecards (`/ats/scorecards`), Automation Templates (`/ats/automation-templates`), and Candidate Tracking Links (`/ats/candidates/{id}/tracking-link`) exist only on backend; `InterviewEvaluations` stage-move button still calls legacy `PATCH /ats/candidates/{id}/stage` instead of `/api/v1/pipeline/applications/{id}/stage`.
   - **Fix:** Point `InterviewEvaluations` to `/api/v1/pipeline/applications/{id}/stage`, add UI screens or remove legacy `/ats/*` endpoints, and unify `/resumes` and `/candidates` upload/match screens.
   - **Files:** `src/pages/InterviewEvaluations.tsx:149`, `server-backend/app/routes/ats_operations.py:110-268`, `src/utils/atsApi.ts`, `src/App.tsx`.

8. **Application notifications ignore job settings & pipeline stage moves send zero emails/alerts (`PARTIAL`)** — `JobEditor` configures `notify_emails` and `send_candidate_confirmation`, but `application_service.py` submit never reads them (nor sends candidate confirmation email); `pipeline_service.py` stage moves never notify users or candidates.
   - **Fix:** Read `opening.notify_emails` and `send_candidate_confirmation` on submit, send applicant confirmation mail, and trigger template emails + in-app alerts on pipeline moves.
   - **Files:** `server-backend/app/services/application_service.py:497-594`, `server-backend/app/services/pipeline_service.py:374-393`, `src/pages/JobEditor.tsx`.

9. **Skill intelligence match, per-candidate edit, and auto-recalc on profile/corrections missing (`BACKEND ONLY` / `PARTIAL`)** — `/api/v1/skills/match`, `/candidate/{id}`, `/recalculate`, and HR edit routes have no UI; `SkillIntelligence.tsx` lacks a Job filter dropdown; candidate profile edit/merge and application `apply_corrections` do not recalculate `candidate_skills`.
   - **Fix:** Add job selector and job-match comparison panel in `SkillIntelligence`, wire per-candidate skill verification in `Candidate360`, and invoke `recalculate_skills_for` after profile edits, merges, and corrections.
   - **Files:** `src/pages/SkillIntelligence.tsx`, `server-backend/app/routes/skill_intelligence.py:72-123`, `server-backend/app/services/candidate_service.py:490-555,705-803`, `server-backend/app/services/application_service.py:703-736`.

10. **Evaluation Form Builder & Admin Reopen have no UI (`BACKEND ONLY`)** — `GET/POST /api/v1/evaluation-forms` and `POST /api/v1/interviews/{id}/evaluations/{user_id}/reopen` work on the backend, while `InterviewEvaluations` uses a fixed 7-competency list and offers no UI to build job/round forms or reopen locked submissions.
    - **Fix:** Add an Evaluation Form Builder drawer/tab and an Admin "Reopen evaluation" action in `InterviewEvaluations`.
    - **Files:** `server-backend/app/routes/evaluation.py:115-180`, `src/pages/InterviewEvaluations.tsx`, `src/utils/phase8Api.ts:108-155`.

11. **Reports & Analytics missing filters, Job/Interview breakdowns, Custom Report Builder & AI Insights (`UI ONLY` / `PARTIAL`)** — `AnalyticsReports` lacks Department & Recruiter dropdowns (supported by backend), renders Department cards inside the `Jobs` tab, shows only funnel/count in `Interviews`, and shows a `"Coming soon"` placeholder in `Custom` reports.
    - **Fix:** Add Department/Recruiter filter selects, build job-wise & interviewer-wise tables, implement custom report query/save, and add summary insights.
    - **Files:** `src/pages/AnalyticsReports.tsx:705-777`, `server-backend/app/routes/analytics.py:63-96`.

12. **Platform & Tenant Settings saved but ignored (`PARTIAL`)** — `validate_file_extension` uses static `ALLOWED_EXTENSIONS` and ignores `platform_settings.allowed_resume_types`; `security.session_timeout_minutes` and `default_language` are never enforced in JWT creation; `tenant_settings.calendar_scheduling` and `duplicate_check` toggles are passive; `AI Configuration` tab shows Save to company admins even though `PUT /api/v1/settings/ai` requires Super Admin.
    - **Fix:** Wire validators and token expiry to platform settings, implement calendar/duplicate enforcement, hide AI provider writes from non-superadmins, and expose an email-template editor on Platform Settings.
    - **Files:** `server-backend/app/utils/validators.py:15-27`, `server-backend/app/core/security.py:27-64`, `server-backend/app/routes/settings.py:44-50`, `src/components/CompanySettings.tsx:353-354`, `src/components/PlatformSettingsView.tsx:37`.

13. **User Account self-service, Forgot Password & Scoped Access missing (`MISSING` / `PARTIAL`)** — `TopHeader` user menu has no Profile / Change Password modal (leaving `PUT /users/me` and `POST /auth/change-password` unreached); Login tells users to ask admins to reset passwords; Hiring Managers / Interviewers are not filtered to only assigned jobs/departments on `/jobs` and `/candidates`.
    - **Fix:** Add Profile/Change Password drawer in `TopHeader`, implement token-based forgot-password reset flow, and enforce job/department ownership filters for Hiring Manager & Interviewer roles.
    - **Files:** `src/components/TopHeader.tsx`, `src/pages/Login.tsx:216`, `server-backend/app/routes/users.py:27-52`, `server-backend/app/routes/auth.py:94-106`, `server-backend/app/core/dependencies.py`.

14. **Candidate deletion/retention request UI & MFA disable UI missing (`BACKEND ONLY`)** — `POST /api/v1/operations/candidates/{id}/delete-request` (GDPR erasure) and `POST /api/v1/auth/mfa/disable` exist on backend with no UI trigger; `notification_logs` (`GET /api/v1/notifications/logs`) also has no UI log viewer.
    - **Fix:** Add GDPR "Erase candidate" action on Candidate 360°, "Disable 2FA" button in Security settings, and an Email Delivery Log view for admins.
    - **Files:** `server-backend/app/routes/operations.py:65-84`, `server-backend/app/routes/auth.py:179-196`, `server-backend/app/routes/notifications.py:65-81`, `src/components/CompanySettings.tsx:372-427`.

15. **Resume Templates screen unlinked & Create Company wizard missing Step 2/3 fields (`PARTIAL`)** — `ResumeTemplates` (`/resume-templates`) is routed in `App.tsx` but absent from sidebar nav; `CreateCompany` Step 2 lacks Admin Phone, Username, Access Permissions, and multiple-admin creation, and Step 3 defers banner/culture/benefits/sections to Career Page Builder.
    - **Fix:** Add `/resume-templates` link in sidebar or remove route; extend `CreateCompany` admin payload and Step 3 content options if onboarding needs one-shot setup.
    - **Files:** `src/components/shell/navigation.tsx:81-143`, `src/App.tsx:139`, `src/pages/CreateCompany.tsx:205-258`, `server-backend/app/routes/job_openings.py:504-508`.

---

## 3. Requirements Tables per SRS Section

### §3.1 Super Admin Dashboard

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Total registered companies | WIRED | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/routes/analytics.py:23-40` | Queries `companies` in system scope; falls back to demo `48` on failure |
| Active companies | WIRED | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/routes/analytics.py:23-40` | Aggregated in `/api/v1/analytics/platform-dashboard` |
| Inactive companies | WIRED | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/routes/analytics.py:23-40` | Shown alongside active count |
| Total job openings | WIRED | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/routes/analytics.py:23-40` | Live cross-tenant total with fallback `1,256` on UI error |
| Total candidates | WIRED | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/routes/analytics.py:23-40` | Live cross-tenant total with fallback `26,340` |
| Total applications | PARTIAL | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/services/analytics_service.py:281-289` | Shown in KPI/funnel, but funnel stages use hardcoded multipliers (`0.638`, `0.225`) |
| Total interviews | WIRED | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/routes/analytics.py:23-40` | Live cross-tenant total with fallback `4,892` |
| Recruitment activity overview | PARTIAL | `src/pages/SuperAdminDashboard.tsx:467-507`, `server-backend/app/services/analytics_service.py:281-289` | Trend + table exist; UI falls back to static demo rows if empty |
| Recently registered companies | PARTIAL | `src/pages/SuperAdminDashboard.tsx:528-534` | Shown via company/recent activity cards; static fallback rows remain |
| Platform usage statistics | PARTIAL | `src/pages/Companies.tsx:243-278`, `src/pages/SuperAdminDashboard.tsx` | Usage meters live per-company in `Companies` drawer; Super Admin dashboard lacks aggregate quota usage |

---

### Screen 1 – Super Admin Dashboard UI

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Left Nav: Dashboard, Companies, Users, Settings, Reports, Audit Logs, Master Data | PARTIAL | `src/components/shell/navigation.tsx:64-79` | `Users` (All Tenants) & `Master Data` are NOT top-level Super Admin sidebar links (only inside workspace Settings) |
| Top Navigation: Global search, notifications, profile | PARTIAL | `src/components/TopHeader.tsx` | Search (`Ctrl+K`) & Notification bell wired; User dropdown only has Settings & Logout (no Profile view) |
| KPI Cards (6 metrics incl. Hires / Selected) | WIRED | `src/pages/SuperAdminDashboard.tsx`, `server-backend/app/routes/analytics.py:23-40` | Displays all 6 cards; UI falls back to hardcoded demo numbers if API empty |
| Recruitment Activity trend chart | PARTIAL | `src/pages/SuperAdminDashboard.tsx` | Chart renders `fetchPlatformDashboard` trend with static fallback series |
| Recruitment Funnel (Applied → Screened → Shortlisted → Interviewed → Selected) | UI ONLY | `server-backend/app/services/analytics_service.py:281-289`, `src/pages/SuperAdminDashboard.tsx:300-306` | `screened_cnt` and `shortlisted_cnt` computed via hardcoded `0.638` and `0.225` multipliers |
| Recent Companies list | PARTIAL | `src/pages/SuperAdminDashboard.tsx:467-507` | Populated from API with hardcoded fallback list |
| Company Activity overview | PARTIAL | `src/pages/SuperAdminDashboard.tsx:467-507` | Shows per-company metrics with static fallback rows |
| Quick Actions (Create Company, Create Admin, Settings, Reports) | UI ONLY | `src/pages/SuperAdminDashboard.tsx:358,369,391` | Links to non-existent routes `/users`, `/settings/platform`, `/plans` |
| Recent Activity (Platform event timeline) | PARTIAL | `src/pages/SuperAdminDashboard.tsx:520,528-534` | Shows audit timeline, but "View all" links to broken `/audit` (should be `/audit-log`) |

---

### §3.2 Company Management

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Create new companies | WIRED | `src/pages/CreateCompany.tsx`, `server-backend/app/routes/job_openings.py:693-723` | `POST /api/v1/companies` creates tenant + optional first admin + branding + audit |
| Edit company details | WIRED | `src/pages/Companies.tsx:78-116`, `server-backend/app/routes/job_openings.py:725-750` | Edit drawer patches via `PATCH /api/v1/companies/{id}` |
| Activate or deactivate companies | WIRED | `src/pages/Companies.tsx:342-364`, `server-backend/app/core/dependencies.py:143-144` | Toggles `is_active`; disabled tenant blocks user login & public careers page |
| Delete or archive companies | PARTIAL | `src/pages/Companies.tsx:342-364`, `server-backend/app/routes/job_openings.py:753-786` | Archive/Restore works (`POST /archive`, `/restore`); no permanent Delete endpoint/UI |
| Create company admin accounts | WIRED | `src/pages/CreateCompany.tsx:205-222`, `server-backend/app/routes/job_openings.py:504-508` | Created on Step 2 of Create Company |
| Assign multiple administrators to a company | MISSING | `src/pages/CreateCompany.tsx:205-222`, `src/pages/Companies.tsx:215` | Wizard takes 1 admin only; Company Admins tab tells Super Admin to open workspace → Users |
| Configure company-specific settings | PARTIAL | `src/pages/Companies.tsx:289-302`, `src/components/CompanySettings.tsx` | Super Admin Companies drawer shows `tenant_settings` read-only; must switch workspace to edit |
| View company recruitment activity | WIRED | `src/pages/Companies.tsx:171-319`, `server-backend/app/routes/job_openings.py:629-677` | Summary API returns jobs, candidates, applications, interviews, hires & last 10 audit events |
| Access company-level dashboards (with audit controls) | WIRED | `src/pages/Companies.tsx:342-364`, `server-backend/app/routes/auth.py:199-220` | `POST /api/v1/auth/switch-company` issues scoped JWT & writes dual platform/company audit logs |
| Manage company subscription or plan | PARTIAL | `src/pages/Plans.tsx`, `server-backend/app/routes/plans.py:23-71`, `server-backend/app/routes/job_openings.py:579-586` | Manual plan catalogue & per-company limits exist; no online billing/invoices/self-serve upgrades |

---

### §3.3 Company Registration Fields

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Company Name | WIRED | `server-backend/app/routes/job_openings.py:563`, `src/pages/CreateCompany.tsx` | Required, stored on company |
| Company Logo | WIRED | `src/pages/CreateCompany.tsx:224-258`, `server-backend/app/routes/branding.py:63-82` | Uploaded/stored via branding asset API |
| Company Website | WIRED | `server-backend/app/routes/job_openings.py:551`, `src/pages/CreateCompany.tsx` | Optional URL stored in profile |
| Industry | WIRED | `server-backend/app/routes/job_openings.py:552`, `src/pages/CreateCompany.tsx` | Stored in company profile |
| Company Description | WIRED | `server-backend/app/routes/job_openings.py:553`, `src/pages/CreateCompany.tsx` | Stored in company profile |
| Address | WIRED | `server-backend/app/routes/job_openings.py:513-519`, `src/pages/CreateCompany.tsx` | Structured `line1`, `line2`, `city`, `state`, `country`, `pincode` |
| Contact Person | WIRED | `server-backend/app/routes/job_openings.py:522-525`, `src/pages/CreateCompany.tsx` | `contact.name` stored |
| Contact Email | WIRED | `server-backend/app/routes/job_openings.py:524`, `src/pages/CreateCompany.tsx` | `contact.email` stored |
| Phone Number | WIRED | `server-backend/app/routes/job_openings.py:525`, `src/pages/CreateCompany.tsx` | `contact.phone` stored |
| Company Status (Active / Inactive) | WIRED | `server-backend/app/routes/job_openings.py:574-576`, `src/pages/Companies.tsx:342-364` | `status` + `is_active` |
| Company Slug | WIRED | `server-backend/app/routes/job_openings.py:564`, `src/pages/CreateCompany.tsx` | Auto-generated or user-specified, unique |
| Career Page URL | WIRED | `server-backend/app/routes/job_openings.py:660-661`, `src/pages/Companies.tsx` | Resolved from slug / subdomain / custom domain |

---

### Screen 2 – Companies List & Management

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Top-Level Summary Cards (6 metrics) | WIRED | `src/pages/Companies.tsx:551-558` | Shows live counts across platform |
| Company Listing Table (Logo, Name, Industry, Jobs, Candidates, Interviews, Plan, Status, Created, Actions) | WIRED | `src/pages/Companies.tsx`, `server-backend/app/routes/job_openings.py:589-600` | Renders all required columns from `/api/v1/companies?all=true` |
| Search & Filters (name, industry, email, status, plan, sort by created) | WIRED | `src/pages/Companies.tsx:564-599` | Client filtering over all-companies list + CSV Export (`:514-523`); no CSV Import |
| Company Actions (View, Edit, Activate/Deactivate, Manage Users, View Portal, Archive) | PARTIAL | `src/pages/Companies.tsx:342-364,215` | No direct "Manage Users" in Super Admin scope without workspace switch; no Import button |
| Company Details Side Panel (Overview, Recruitment Summary, Actions) | PARTIAL | `src/pages/Companies.tsx:171-319` | Overview, Admins (link-only), Settings (read-only), Activity; cannot edit settings/admins inline |

---

### Screen 3 – Create Company Wizard

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Step 1 – Company Details (incl. Country, State, City, Pincode) | WIRED | `src/pages/CreateCompany.tsx`, `server-backend/app/routes/job_openings.py:513-568` | All 13 fields supported |
| Step 2 – Admin & Access (Name, Email, Phone, Username, Role, Password/Invite, Permissions) | PARTIAL | `src/pages/CreateCompany.tsx:205-222`, `server-backend/app/routes/job_openings.py:504-508` | Collects `email_domains`, `full_name`, `email`, `password` only; missing Admin Phone, Username, Invite toggle, and Access Permissions |
| Step 3 – Branding & Career Page (Logo, Banner, Colors, Culture, Benefits, Content, URL) | PARTIAL | `src/pages/CreateCompany.tsx:224-258` | Only Logo, 2 brand colors, and `career_headline`; Banner/Culture/Benefits/Content deferred (`:254-256`) |
| Step 4 – Plan & Review (Plan, User/Job/Storage Limits, Portal Config, Review, Confirm) | WIRED | `src/pages/CreateCompany.tsx`, `server-backend/app/routes/job_openings.py:528-586` | Plan presets populate limits; supports review & confirm |
| Live Career Page Preview & unique URL validation | WIRED | `src/pages/CreateCompany.tsx:24-54` | Live preview updates as fields change; backend enforces unique slug |

---

### Screen 4 – Company Admin Dashboard

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| KPI Cards (Active Jobs, Total Candidates, New Apps, Interviews, Hires, Avg. Time to Hire) | PARTIAL | `src/pages/CompanyDashboard.tsx:140-229`, `server-backend/app/services/analytics_service.py:488-490` | `avg_time_to_hire` falls back to hardcoded `24.0`/`22.0` days & `-18.2%`; UI has static fallbacks |
| Hiring Funnel chart | UI ONLY | `server-backend/app/services/analytics_service.py:507-508`, `src/pages/CompanyDashboard.tsx:248-254` | Backend uses hardcoded `0.692` and `0.222` multipliers instead of stage queries |
| Recruitment Trend graph + date range presets (7d, 30d, 90d, Custom) | WIRED | `src/pages/CompanyDashboard.tsx`, `server-backend/app/routes/analytics.py:43-60` | Supports `days`, `start_date`, `end_date` |
| Recent Job Openings table | PARTIAL | `src/pages/CompanyDashboard.tsx:106,336` | Displayed with fallback rows; "Jobs" / "View all" CTA points to `/jobs` (public careers) instead of `/job-openings` |
| Upcoming Interviews list | WIRED | `src/pages/CompanyDashboard.tsx:357-363` | Queries real upcoming interviews with static fallback items |
| Recent Candidates overview | PARTIAL | `src/pages/CompanyDashboard.tsx:402-437` | Static fallback if empty; "View All Candidates" at `:437` navigates to `/pipeline` instead of `/database` |

---

### Screen 5 – Job Openings Management

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Job KPI Cards (6 metrics incl. Avg. Time to Hire) | PARTIAL | `src/pages/JobOpenings.tsx`, `server-backend/app/routes/job_openings.py:297-302` | Shows Total/Open/Pending/Draft/Closed/Apps; missing per-screen Avg Time to Hire KPI |
| Search & Filter (Title, Code, Dept, Location, Status, Experience, Reset) | WIRED | `src/pages/JobOpenings.tsx` | Filters & reset implemented |
| Job Listing Table (Code, Title, Dept, Location, Exp, Applicants, Status, Closing Date, Actions) | WIRED | `src/pages/JobOpenings.tsx`, `server-backend/app/routes/job_openings.py:273-281` | All columns rendered + CSV export & import (`:305-343`) |
| Job Actions (View, Edit, Duplicate, Close, Reopen, Archive, View Applications, Approve/Reject) | WIRED | `src/pages/JobOpenings.tsx`, `server-backend/app/routes/job_openings.py:468-496` | Full lifecycle actions incl. approval toggle (`:742-754`) |
| Job Details Side Panel & Hiring Progress | PARTIAL | `src/pages/JobOpenings.tsx:209,273-276` | `:209` still shows placeholder `"Screened and shortlisted counts arrive with the hiring pipeline."`; `:273-276` Interviews tab shows only a count & link |

---

### Screen 6 – Create / Edit Job Opening

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| 5-step job wizard (Details, Requirements, Description, Hiring & Workflow, Publish & Settings) | WIRED | `src/pages/JobEditor.tsx:1-482` | Jump navigation across all 5 steps + Job Templates load/save |
| Job Details (Title, auto Job Code, Dept, Type, Work Mode, Location, Vacancies, Min/Max Exp) | WIRED | `src/pages/JobEditor.tsx`, `server-backend/app/routes/job_openings.py:284-294` | All fields supported |
| Primary Skills & Secondary Skills | WIRED | `src/pages/JobEditor.tsx` | Tag editors for required (primary) and preferred (secondary) skills |
| Candidate Requirements (Qualification, Experience, Salary, Notice period, Certifications) | WIRED | `src/pages/JobEditor.tsx` | All fields incl. currency & salary period |
| Job Description (Summary, Responsibilities, What We Offer, Keywords/Tags) | WIRED | `src/pages/JobEditor.tsx` | Stored cleanly on job opening |
| Hiring Workflow (Interview rounds: add, remove, reorder, duration, interview type) | WIRED | `src/pages/JobEditor.tsx` | Drag/button reorder with type and duration |
| Additional Settings (Publish, Accept Apps, Show Salary, Deadline, Hiring Mgr, Notify Email, Confirmation) | PARTIAL | `src/pages/JobEditor.tsx`, `server-backend/app/services/application_service.py:497-594` | UI saves `notify_emails` and `send_candidate_confirmation`, but `ApplicationService.submit()` never reads them |
| Live Job Preview panel & Save Draft / Publish actions | WIRED | `src/pages/JobEditor.tsx` | `JobPreview` renders live alongside editor |

---

### Screen 7 – Candidate Management List

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Candidate Dashboard Metrics (Total, New, Shortlisted, Interview Scheduled, Selected, Rejected) | WIRED | `src/pages/CandidateDatabase.tsx`, `server-backend/app/routes/candidates.py:122-128` | `/api/v1/candidates/summary-stats` |
| Candidate Listing Table (Photo/Name/ID, Primary/Secondary Skills, Exp, Applied Job, Applied Date, Rating, Status, Actions) | PARTIAL | `src/pages/CandidateDatabase.tsx`, `server-backend/app/routes/candidates.py:84-119` | Missing separate Primary vs Secondary skills columns, Applied Date column, Rating column, and Add/Import button |
| Search & Filter (AI search, Name, Email, Skills, Job, Exp, Location, Rating, Status, Applied date, Education) | PARTIAL | `src/pages/CandidateDatabase.tsx`, `src/pages/JDMatch.tsx:168-205` | `CandidateDatabase` supports text, job, stage, source, location, exp, tags, date range; lacks AI prompt search (`JDMatch` has it separately), Rating, Education filters |
| Candidate Actions (View 360, Edit, Resume, Schedule Interview, Change Status, Notes, Tags) | PARTIAL | `src/pages/CandidateDatabase.tsx`, `src/pages/Candidate360.tsx` | View/Tags/Owner/Duplicate Merge work; inline Schedule Interview, Change Status, Notes live in Candidate 360° or Pipeline |
| Bulk Actions (Status update, Interview schedule, Tagging, Export, Send email) | PARTIAL | `src/pages/CandidateDatabase.tsx:115,261-275,916-978` | Tagging & CSV Export work; Bulk Assign Owner is **broken** (`apiFetch("/users")` at `:115` omits `BASE_URL`); Bulk Schedule Interview & Send Email are missing |
| Candidate sub-navigation filters (All, New, Shortlisted, Interviewing, Selected, Rejected, Database) | PARTIAL | `src/components/shell/navigation.tsx:81-143`, `src/pages/CandidateDatabase.tsx` | Single Candidates screen with stage dropdown; no dedicated sidebar sub-links |

---

### Screen 8 – Candidate Profile 360°

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Single-view header + contact, experience, education, links, notice period | PARTIAL | `src/pages/Candidate360.tsx:462` | Core profile loads; `:462` hardcodes `"30 Days"` fallback notice period; missing top Schedule/Shortlist/Status bar & Prev/Next buttons |
| Original Resume view & download | WIRED | `src/pages/Candidate360.tsx` | Uses signed URLs from backend |
| Skill matrix (Primary/Secondary classification & proficiency) | PARTIAL | `src/pages/Candidate360.tsx`, `src/utils/skillIntelligenceApi.ts` | Shows flat skills pills; does NOT call `fetchCandidateSkills` / `editCandidateSkill` for Primary/Secondary/proficiency |
| Application history tab | WIRED | `src/pages/Candidate360.tsx`, `server-backend/app/routes/candidates.py:194-201` | Lists tenant applications; missing visual hiring progress stepper |
| Interview scores & evaluations tab | WIRED | `src/pages/Candidate360.tsx` | Displays interview list & feedback |
| Recruiter notes & tags + Activity timeline | WIRED | `src/pages/Candidate360.tsx`, `server-backend/app/routes/candidates.py:215-245` | Add/delete notes with mentions, tags, and timeline |

---

### Screen 9 – Resume Parser & AI Extraction Review

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Extraction confidence display | PARTIAL | `src/pages/Candidate360.tsx:652-697`, `src/pages/Applications.tsx:156-189` | `Applications.tsx` displays real confidence; `Candidate360.tsx` `extraction` tab hardcodes `"High"` on every field |
| Editable candidate personal details, education & employment history | PARTIAL | `src/pages/Applications.tsx:156-189`, `src/pages/Candidate360.tsx:622-722` | `Applications.tsx` compares & copies candidate corrections (`apply-corrections`); `Candidate360` extraction tab is read-only |
| Primary & secondary skills validation | PARTIAL | `src/pages/Applications.tsx`, `server-backend/app/routes/skill_intelligence.py:94-103` | Neither `Applications` nor `Candidate360` lets HR edit Primary/Secondary skill class on review screen |
| AI insights and job FitScore | PARTIAL | `src/pages/Applications.tsx`, `src/pages/Candidate360.tsx` | Match score shown on Applications (`JobMatchBadge`); narrative AI insights missing in Candidate360 extraction tab |
| Side-by-side original resume preview | WIRED | `src/pages/Candidate360.tsx`, `src/pages/Applications.tsx` | Resume viewer works with controlled file links |
| Re-process resume | WIRED | `src/pages/Candidate360.tsx`, `src/pages/Applications.tsx`, `server-backend/app/routes/candidates.py:248-290` | Triggers async `ai-parser` re-parse |
| Save, update & Approve Candidate Profile | UI ONLY | `src/pages/Candidate360.tsx:713-719`, `src/pages/Applications.tsx` | `Candidate360:713-719` `"Approve Profile"` is a stub toast (`onClick={() => toast(...)}`); `Applications.tsx` uses real `/review` API |

---

### Screen 10 – Interview Scheduling Calendar

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Interview calendar – Day, Week & Month views + drag reschedule | WIRED | `src/pages/InterviewCalendar.tsx`, `src/components/interview/CalendarViews.tsx` | Full grid views and drag-drop reschedule with conflict checks |
| KPI cards (Total, completed, rescheduled, pending feedback) | WIRED | `src/pages/InterviewCalendar.tsx` | Computed from interviews API |
| Schedule form: Candidate, Job, Round, Multiple interviewers/panel, Date/Time/Duration | WIRED | `src/components/interview/ScheduleInterviewForm.tsx`, `server-backend/app/routes/interview.py` | Full scheduling + `/interview-panels/check-conflicts` |
| Online, in-person & telephone modes + meeting link | WIRED | `src/components/interview/ScheduleInterviewForm.tsx` | Supports all 3 modes & links |
| Candidate and panel invitations + `.ics` | WIRED | `server-backend/app/services/interview_service.py`, `server-backend/app/routes/evaluation.py:182-196` | Sends emails w/ `.ics` and `.ics` download endpoint |
| Daily interview list with click/quick view actions | UI ONLY | `src/pages/InterviewCalendar.tsx:91,262,365,482,493` | `const [, setSelected] = useState(...)` discards selected interview; clicking events or "View" opens nothing |

---

### Screen 11 – Interview Panel Management

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Panel creation, editing, duplication, active/inactive toggle & deletion | WIRED | `src/pages/InterviewPanels.tsx`, `server-backend/app/routes/evaluation.py:53-93` | Full CRUD on `/api/v1/interview-panels` |
| Interviewer directory | WIRED | `src/pages/InterviewPanels.tsx` | Toggleable directory showing active interviewers |
| Technical expertise & skill mapping | WIRED | `src/pages/InterviewPanels.tsx` | Expertise tag management per panel |
| Panel lead designation & member role assignment | WIRED | `src/pages/InterviewPanels.tsx` | Assigns lead and members |
| Panel availability settings | WIRED | `src/pages/InterviewPanels.tsx` | Weekly availability windows (`COMMON`) |
| Panel utilization and job/round assignment | PARTIAL | `src/pages/InterviewPanels.tsx` | Supports `job_ids` assignment & count metrics, but `rounds` array has no UI selector in panel form |

---

### Screen 12 – Interview Evaluation & Scoring

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Candidate and interview round details | WIRED | `src/pages/InterviewEvaluations.tsx`, `server-backend/app/routes/evaluation.py:140-150` | Displays selected interview & Prev/Next switcher |
| Structured competency evaluation & configurable criteria/weights | PARTIAL | `src/pages/InterviewEvaluations.tsx`, `src/utils/phase8Api.ts:108-116`, `server-backend/app/routes/evaluation.py:115-135` | `GET/POST /evaluation-forms` is `BACKEND ONLY`; UI hardcodes 7 `DEFAULT_CRITERIA` (`code_technical`..`overall`) |
| 1–5 rating per competency & automatic weighted score calculation | WIRED | `src/pages/InterviewEvaluations.tsx`, `src/utils/phase8Api.ts:175-180` | Real-time weighted sum & radial fit % |
| Round-wise score tracking & comments | WIRED | `src/pages/InterviewEvaluations.tsx` | 5 sub-tabs incl. `RoundWiseCard`, history, scores, notes |
| Hiring recommendations (Next Round, Select, Hold, Reject) | WIRED | `src/pages/InterviewEvaluations.tsx` | Persisted on evaluation submission |
| Save Draft / Submit lock & Admin Reopen | PARTIAL | `src/pages/InterviewEvaluations.tsx`, `server-backend/app/routes/evaluation.py:153-180` | Draft/Submit works; `POST /interviews/{id}/evaluations/{user_id}/reopen` has no UI button (`BACKEND ONLY`) |
| Post-evaluation stage move suggestion | UI ONLY | `src/pages/InterviewEvaluations.tsx:137-163,149`, `server-backend/app/routes/ats_operations.py:110` | `"Move candidate to ..."` calls legacy `PATCH /ats/candidates/{id}/stage` instead of `/api/v1/pipeline/applications/{id}/stage` |

---

### Screen 13 – Skill Matrix & Primary/Secondary Skill Engine

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Candidate-wise skill matrix & heatmap | WIRED | `src/pages/SkillIntelligence.tsx`, `server-backend/app/routes/skill_intelligence.py:116-122` | `matrix` tab displays skills per candidate |
| Primary Skills (Core) vs Secondary Skills (Supporting) & proficiency 1–5 | PARTIAL | `src/pages/SkillIntelligence.tsx`, `server-backend/app/routes/skill_intelligence.py:72-104` | Matrix shows classifications & configurable weights; per-candidate edit (`PUT /skills/candidate/{id}/{skill}`) has no UI |
| Candidate-to-job skill match % & skill gap analysis | BACKEND ONLY | `server-backend/app/routes/skill_intelligence.py:106-113`, `src/utils/skillIntelligenceApi.ts` | `GET /api/v1/skills/match` & `fetchJobSkillMatch` are never called in UI; Job filter dropdown is absent from `SkillIntelligence` |
| Experience / Skill Type / Match Score filters & Selected Candidate panel | MISSING | `src/pages/SkillIntelligence.tsx` | Screen 13 filters, Job filter dropdown, and candidate classification side panel are missing |
| Skill demand distribution | WIRED | `src/pages/SkillIntelligence.tsx` | `demand` tab renders distribution chart |
| AI Skill Insights & Suggested additional skills | PARTIAL | `src/pages/SkillIntelligence.tsx`, `server-backend/app/services/skill_intelligence_service.py` | Basic frequency data exists; dedicated AI Skill Insights card / suggestions missing |
| Skill taxonomy management & merge + Exportable skill matrix | WIRED | `src/pages/SkillIntelligence.tsx`, `server-backend/app/routes/skill_intelligence.py:125-165` | Taxonomy merge tab + CSV export wired (`MasterDataManager` also manages `skill`/`skill_group`) |

---

### Screen 14 – Recruitment Pipeline Kanban

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Visual drag-and-drop Kanban pipeline & stage counts | WIRED | `src/pages/RecruitmentPipeline.tsx`, `server-backend/app/routes/pipeline.py:98-146` | Drag-drop & quick move menu across stages |
| Configurable stages (Applied → Screening → Shortlisted → Interview → Selected → Offer → Hired → Rejected → On Hold → Withdrawn) | WIRED | `src/pages/RecruitmentPipeline.tsx`, `server-backend/app/routes/pipeline.py:56-94` | `stages` tab adds/reorders/colors/deletes w/ safe reassign & reason rules |
| Candidate cards (skills, ratings, profile IDs) & Filters (Job, Recruiter, Search, Sort) | WIRED | `src/pages/RecruitmentPipeline.tsx`, `server-backend/app/routes/pipeline.py:98-122` | All filter params supported + Bulk Move in List tab |
| Pipeline funnel analytics, conversion % & hiring progress vs vacancies | WIRED | `src/pages/RecruitmentPipeline.tsx` | Dedicated `analytics` tab w/ SVG vacancy ring |
| Inline `+ Add Candidate` modal | PARTIAL | `src/pages/RecruitmentPipeline.tsx:449-450` | Button navigates to `/upload` instead of inline quick-add modal |

---

### Screen 15 – Company Career Page Builder

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Drag-and-drop sections & visibility toggles | WIRED | `src/pages/CareerPageBuilder.tsx`, `server-backend/app/routes/career_page.py:44-55` | Reorders & toggles all section types |
| Hero banner, headline, About, Culture, Life at Company, Benefits, Open Positions, Testimonials, FAQ, Gallery, Video editors | WIRED | `src/pages/CareerPageBuilder.tsx` | Editors for every content block |
| Live desktop/tablet/mobile preview & multiple templates | WIRED | `src/pages/CareerPageBuilder.tsx` | `classic`, `modern`, `minimal` templates + live iframe |
| Logo, favicon, brand color & SEO/sharing settings | WIRED | `src/pages/CareerPageBuilder.tsx`, `src/components/BrandingSettings.tsx` | Linked to company branding & SEO fields |
| Unique career URL, subdomain / custom domain & Publish/Discard workflow | WIRED | `src/pages/CareerPageBuilder.tsx`, `src/pages/CareerPageIntegrate.tsx`, `server-backend/app/routes/career_page.py:58-141` | Draft/publish + DNS verification + integration test |

---

### Screen 16 – Public Company Career Page

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Company branding, logo, navigation & Hero banner CTA | WIRED | `src/careers/CareersPage.tsx`, `src/careers/sections.tsx:80-203` | Tenant-themed header, hero & Explore CTA |
| Culture, video, value proposition, gallery & testimonials | WIRED | `src/careers/sections.tsx:207-422` | Renders all builder sections dynamically |
| Job search & filters (department, location, experience, work mode) | WIRED | `src/careers/CareersPage.tsx`, `src/careers/api.ts` | Client/public filtering over published open roles |
| Job cards, skill tags & Apply Now CTA | WIRED | `src/careers/CareersPage.tsx` | Responsive cards linking to job detail / apply |
| Responsive layout, approved+published visibility & tenant URL / embed widget | WIRED | `src/careers/embed.tsx`, `server-backend/app/routes/job_openings.py:100-115`, `server-backend/app/routes/career_page.py:75-88` | Disabled companies return 404; `/embed.js` serves standalone widget |

---

### Screen 17 – Job Detail Page

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Title, banner, Job ID, Dept, Location, Experience, Work Mode & Posted Date | WIRED | `src/careers/sections.tsx:502-569` | Facts strip & banner rendered cleanly |
| Overview, Key Responsibilities, Requirements, Required & Good-to-have skills | WIRED | `src/careers/sections.tsx:571-590` | Displays all job sections |
| Salary/benefits and perks | WIRED | `src/careers/sections.tsx:591-603` | Shown when configured on job |
| Prominent Apply Now CTA & Back to Open Positions navigation | WIRED | `src/careers/sections.tsx:543-545,609-611,643` | Opens Screen 18 Apply flow or returns to listing |
| Social sharing & Company profile block | WIRED | `src/careers/sections.tsx:464-498,615-629` | LinkedIn, WhatsApp, FB, X, Email, Copy link + About block |

---

### Screen 18 – Candidate Application Form

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Candidate verification / registration step | WIRED | `src/careers/ApplyPage.tsx:119-189`, `server-backend/app/routes/job_openings.py:127-140` | Passwordless 6-digit email OTP per Decision 13 |
| 5-step application wizard (Personal, Education, Experience, Skills/Other, Review) | WIRED | `src/careers/ApplyPage.tsx:35-41,636-754` | Stepper validates Step 1 before advancing |
| Resume upload (PDF, DOC, DOCX) & async AI pre-fill + Extracted Data modal | WIRED | `src/careers/ApplyPage.tsx:193-326,460-494`, `server-backend/app/routes/job_openings.py:170-196` | Polls draft endpoint and fills empty fields non-destructively |
| Education, Work Experience, Skills, Certifications, LinkedIn/GitHub/Portfolio, Salary & Notice period | WIRED | `src/careers/ApplyPage.tsx:330-411,650-735` | Dynamic repeatable lists and currency/CTC formatting |
| Privacy consent, local Save as Draft, Submit & Confirmation screen | WIRED | `src/careers/ApplyPage.tsx:521-542,605-612,759-776`, `server-backend/app/routes/job_openings.py:199-215` | Saves draft in `localStorage`; records consent IP on backend submit |

---

### Screen 19 – Company User Management & Role Permissions

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| User KPI cards & role distribution | WIRED | `src/components/UsersOverview.tsx:10-34`, `server-backend/app/routes/users.py:54-83` | Live totals, pending invites, active/inactive & distribution bar |
| User directory & Invite / Resend / Cancel / Activate / Deactivate workflow | WIRED | `src/components/RoleManagement.tsx:471-567`, `src/components/InvitationsPanel.tsx`, `server-backend/app/routes/invitations.py`, `src/pages/AcceptInvite.tsx` | Email invite + public `/accept-invite` onboarding flow |
| 7 Default roles + Custom role creation + Module-action Permission Matrix | WIRED | `src/components/RoleManagement.tsx:382-468`, `src/components/PermissionMatrix.tsx`, `server-backend/app/core/permissions.py:20-182` | All 7 roles & 14-module matrix persisted via `/api/v1/roles` |
| Departments & Teams management | PARTIAL | `src/components/RoleManagement.tsx:784-802`, `src/components/MasterDataManager.tsx` | Flat `department` dropdown exists; Teams / reporting sub-groups do not exist |
| Access restrictions (Hiring Manager / Interviewer scoped to assigned jobs/departments) | PARTIAL | `server-backend/app/core/dependencies.py:249-285`, `src/pages/InterviewManagement.tsx:201-246` | RBAC checks module actions only (in `"warn"` mode); no backend filter restricting jobs/candidates by assigned department/job |
| Bulk user management | MISSING | `src/components/RoleManagement.tsx:485-562`, `server-backend/app/routes/users.py` | No row checkboxes or bulk activate/deactivate/role endpoints |
| Audit logs view inside Users module | PARTIAL | `src/pages/AuditLog.tsx`, `src/components/AdminAuditLog.tsx` | Exists on `/audit-log` (not embedded inside `RoleManagement` screen) |

---

### Screen 20 – Recruitment Reports & Analytics Dashboard

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| KPI summary, Funnel, Conversion rates & Monthly trends | WIRED | `src/pages/AnalyticsReports.tsx`, `server-backend/app/routes/analytics.py:63-96` | `dashboard` and `hiring` tabs |
| Application source & Department performance analytics | WIRED | `src/pages/AnalyticsReports.tsx` | `sources` tab and department breakdown cards |
| Recruiter productivity & performance | WIRED | `src/pages/AnalyticsReports.tsx` | `recruiters` tab |
| Interview analytics breakdown | PARTIAL | `src/pages/AnalyticsReports.tsx:705-732` | `interviews` tab renders only summary count + funnel; lacks interviewer-wise ratings/completion breakdown |
| Job-wise reports | UI ONLY | `src/pages/AnalyticsReports.tsx:734-768` | `jobs` tab calls `renderDepartmentCard("")` instead of rendering a job-wise performance table |
| Date, Job, Department & Recruiter filters | PARTIAL | `src/pages/AnalyticsReports.tsx`, `server-backend/app/routes/analytics.py:64-74` | Backend accepts `department` and `recruiter_id`, but UI has no Department or Recruiter filter dropdowns |
| Custom report builder & AI recruitment insights | UI ONLY | `src/pages/AnalyticsReports.tsx:770-777` | `custom` tab displays `"Coming soon — custom report builder..."`; no AI insights narrative |
| Export / Download reports | WIRED | `src/pages/AnalyticsReports.tsx`, `server-backend/app/routes/analytics.py:99-140` | Downloads filtered CSV |

---

### Screen 21 – Company Settings & Tenant Configuration

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Company profile, type, size, description, contact & location details | WIRED | `src/components/CompanySettings.tsx`, `server-backend/app/routes/job_openings.py:544-560,725-750` | Stored via `PATCH /api/v1/companies/{id}` |
| Logo, favicon, dark mode & Brand color customization | WIRED | `src/components/BrandingSettings.tsx:209-474`, `server-backend/app/routes/branding.py:32-82` | Full white-labeling + WCAG contrast check + live preview |
| Recruitment workflow settings (AI parsing, duplicate check, multi-department, job approval, registration, retention, calendar sync) | PARTIAL | `src/components/CompanySettings.tsx:353-354`, `src/pages/JobOpenings.tsx:742-754`, `docs/multi-tenant-job-portal-plan.md:292-293` | `require_approval` & `data_retention_months` work manually; `candidate_registration` switch is `disabled`; `calendar_scheduling` notes sync comes later; `duplicate_check` passive |
| Timezone configuration | WIRED | `src/components/CompanySettings.tsx`, `server-backend/app/routes/evaluation.py:224-236` | Used by interview scheduling |
| Email templates & SMTP settings | WIRED | `src/components/MailTemplates.tsx`, `server-backend/app/routes/templates.py:22-61`, `server-backend/app/routes/settings.py:15-36` | CRUD + send-test works; automated event triggers still missing on stage changes |
| Integrations (API keys & AI config) | PARTIAL | `src/components/IntegrationApiSettings.tsx`, `src/pages/Settings.tsx`, `server-backend/app/routes/settings.py:44-50` | Integration API keys wired; `Settings.tsx:48-51` URL tab sync misses `ai_config`/`app_config`, and `PUT /settings/ai` returns 403 for non-superadmins |

---

### Screen 22 – Super Admin – Platform Settings & Global Configuration

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Global platform configuration (Name, URL, Support email, Timezone, Language, Allowed file types) | PARTIAL | `src/components/PlatformSettingsView.tsx:25-32,72,96`, `server-backend/app/utils/validators.py:15-27` | Saved to DB via `/operations/platform-settings`, but `validators.py` ignores `allowed_resume_types` and `default_language` has no i18n consumer |
| Global Master Data & Taxonomy (Skills, Skill groups, Job categories, Industries, Experience, Education, Locations) | WIRED | `src/components/MasterDataManager.tsx:30-202`, `server-backend/app/routes/masters.py`, `server-backend/app/services/master_service.py:20-45` | Platform + tenant hybrid scoping works for all 8 master types |
| Subscription Plans & Pricing management | PARTIAL | `src/pages/Plans.tsx:148`, `server-backend/app/routes/plans.py`, `src/components/PlatformSettingsView.tsx:468` | Plan CRUD & limits work; no billing/payments; `PlatformSettingsView:468` links to broken `/plans` (route is `/platform/plans`) |
| Default Recruitment Workflow configuration | MISSING | `src/components/PlatformSettingsView.tsx`, `server-backend/app/routes/pipeline.py` | Pipelines are configurable per company/job only; no Super Admin platform default workflow |
| Global Email & Notification templates | PARTIAL | `src/components/PlatformSettingsView.tsx:37`, `src/components/BrandingSettings.tsx:450-463` | `email_templates` exists in `PlatformSettingsData` (`:37`) and `BrandingService`, but `PlatformSettingsView` has no UI editor for it |
| Platform Integrations management | PARTIAL | `src/components/PlatformSettingsView.tsx:38-44` | Toggle UI persists metadata in `platform_settings.integrations`, with no live provider connectors |
| MFA and SSO policies + Security (Session timeout) | PARTIAL | `src/components/PlatformSettingsView.tsx:32-36`, `src/pages/Login.tsx:220-250`, `server-backend/app/core/security.py:27-64`, `server-backend/app/routes/auth.py:112-196` | TOTP MFA works & policy flags exist; **no SSO (OIDC/SAML) routes**, `session_timeout_minutes` is ignored by JWT creation (`settings.ACCESS_TOKEN_EXPIRE_MINUTES` used), and `/auth/mfa/disable` has no UI |
| Data retention runner | WIRED | `src/components/PlatformSettingsView.tsx:21-22`, `server-backend/app/routes/operations.py:31-62` | Manual Dry-Run & Apply buttons work |
| Audit Logs & System Health & Background Jobs | PARTIAL | `src/components/PlatformSettingsView.tsx:428-437,501`, `server-backend/app/services/health_service.py:91-128`, `server-backend/app/core/lifespan.py:114-124` | Health endpoint checks DB/AI parser, but fabricates 3 cron job runs (`health_service.py:91-128`), UI uses hardcoded fallbacks (`45 GB`, `1.2 ms`), and link `:501` `/audit` is broken |
| Global Users (All Tenants) module | MISSING | `docs/srs/hirelogics_srs.md:841-842`, `src/pages/SuperAdminDashboard.tsx:358`, `src/App.tsx` | Listed in SRS modules & linked at `/users`, but no cross-tenant user directory screen or API exists |

---

### §4.1–§4.20 System Modules (Uncovered / Module-Level Requirements)

*(Covers module-level requirements from SRS §4.1–§4.20 not already captured one-to-one in Screens 1–22 above.)*

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| §4.16 Keep AI skill/match scores advisory & no auto-reject (§4.9 / §4.16) | WIRED | `src/pages/Applications.tsx`, `server-backend/app/services/application_service.py:497-594` | No automatic AI rejection exists anywhere in application/pipeline flow |
| §4.17 Record role changes & user lifecycle in audit logs | WIRED | `server-backend/app/routes/users.py:115,148,167,185`, `server-backend/app/routes/roles.py:80,99` | Creates/updates/role-changes/deletes write `record_audit` |
| §4.17 Legacy ATS Offer Management (in codebase beyond SRS Screen 14) | BACKEND ONLY | `server-backend/app/routes/ats_operations.py:198-224`, `src/utils/atsApi.ts`, `src/App.tsx` | Complete API + client wrapper (`fetchOffers`/`createOffer`/`updateOfferStatus`), zero routes/UI |
| §4.17 Legacy ATS Onboarding Checklists (in codebase) | BACKEND ONLY | `server-backend/app/routes/ats_operations.py:227-241`, `src/utils/atsApi.ts`, `src/App.tsx` | API + client wrapper (`fetchOnboardingList`/`saveOnboardingChecklist`), zero routes/UI |
| §4.17 Legacy ATS Scorecards (in codebase) | BACKEND ONLY | `server-backend/app/routes/ats_operations.py:182-195`, `src/utils/atsApi.ts`, `src/App.tsx` | API + client wrapper (`fetchScorecards`/`submitScorecard`), zero routes/UI |
| §4.11 Candidate self-service status link generator (`POST /ats/candidates/{id}/tracking-link`) | BACKEND ONLY | `server-backend/app/routes/ats_operations.py:261-267`, `src/pages/CandidateTracker.tsx:1-139` | Public `/track/:token` viewer works, but no staff button generates/copies the link |
| §4.10 Legacy Resume Upload (`/upload`), JD Match (`/jd-match`) & Resume Templates (`/resume-templates`) | PARTIAL | `src/App.tsx:136-142`, `src/components/shell/navigation.tsx:81-143,190`, `src/pages/Upload.tsx:217` | `/resume-templates` is unlinked from sidebar; `/upload` & `/jd-match` write/search `/api/v1/resumes` instead of unified `/api/v1/candidates` |
| §4.1 User profile self-edit (`PUT /users/me`), change password (`POST /auth/change-password`), & self-register (`POST /auth/register`) | BACKEND ONLY | `server-backend/app/routes/users.py:40-52`, `server-backend/app/routes/auth.py:34-48,94-106`, `src/components/TopHeader.tsx` | No Profile or Change Password UI in TopHeader menu; Login (`:216`) lacks Forgot Password |

---

### §4.21 Notifications

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Send application acknowledgement email to candidate | MISSING | `server-backend/app/services/application_service.py:497-594`, `src/pages/JobEditor.tsx` | `ApplicationService.submit()` never emails candidate or reads `opening.send_candidate_confirmation` |
| Notify recruiters about new applications | PARTIAL | `server-backend/app/services/application_service.py:579-589` | Sends in-app notification to `"candidates:edit"` permission holders; ignores `opening.notify_emails` and sends no email |
| Send interview invitations, reminders, reschedules & cancellations | WIRED | `server-backend/app/services/interview_service.py`, `server-backend/app/services/interview_reminders.py`, `server-backend/app/core/lifespan.py:114-124` | Scheduler runs in lifespan for 24h/1h reminders; create/reschedule/cancel email `.ics` invites |
| Notify interviewers about pending evaluations | MISSING | `server-backend/app/services/interview_reminders.py`, `server-backend/app/services/evaluation_service.py` | No reminder job or trigger notifies interviewers for overdue evaluations |
| Send candidate status communications where configured | PARTIAL | `server-backend/app/services/pipeline_service.py:374-393`, `server-backend/app/routes/ats_operations.py:244-258` | `ats/automation-templates` is `BACKEND ONLY`; `PipelineService.move_candidate_stage()` never sends candidate status emails |
| Email and in-app notifications + Email dispatch log viewer | PARTIAL | `src/components/TopHeader.tsx`, `server-backend/app/routes/notifications.py:21-81`, `server-backend/app/services/interview_service.py` | In-app bell & `MailTemplates` work, **but** `GET /api/v1/notifications/logs` is `BACKEND ONLY` (no UI), and `InterviewService` does not log to `notification_logs` |
| Optional SMS or WhatsApp integrations | BACKEND ONLY | `server-backend/app/routes/ats_operations.py:93-100,244-258`, `docs/multi-tenant-job-portal-plan.md:247` | Deferred per plan §6; WhatsApp template fields exist only in unused `automation-templates` endpoint |

---

### §4.22 Audit Logs

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Record important user and system actions | PARTIAL | `server-backend/app/routes/job_openings.py:480,719,747,766,784`, `server-backend/app/routes/users.py:115-185`, `server-backend/app/services/pipeline_service.py:374-393`, `server-backend/app/services/interview_service.py` | Audited for companies, users, roles, jobs, branding, masters, plans, applications, pipeline, evaluations; **`InterviewService` never calls `record_audit`** |
| Capture actor, tenant, action, affected record, timestamp & details | WIRED | `server-backend/app/routes/audit.py:33-52`, `src/pages/AuditLog.tsx` | Structured schema stored and displayed |
| Search and filter logs (+ CSV export) | PARTIAL | `server-backend/app/routes/audit.py:33-76`, `src/components/AdminAuditLog.tsx:10` | Filters & CSV export work; `AdminAuditLog` entity dropdown (`:10`) omits candidate/application/workflow/retention entities; duplicate ATS log collection (`/ats/audit-logs`) |
| Keep platform-level and tenant-level logs separated | WIRED | `server-backend/app/routes/audit.py:25-30`, `server-backend/app/routes/job_openings.py:719` | Enforces `is_superadmin` check for `?scope=platform` |

---

### §5 Business Rules

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Each company treated as a separate tenant | WIRED | `server-backend/app/core/dependencies.py:131-152`, `docs/multi-tenant-job-portal-plan.md:16` | Shared DB with tenant scoping (`company_id`) |
| Every tenant-owned record associated with a tenant ID | WIRED | `server-backend/app/core/dependencies.py:146`, `docs/multi-tenant-job-portal-plan.md:16,70` | Enforced via tenant context wrapper |
| Users only access data allowed by tenant & permissions | PARTIAL | `server-backend/app/core/config.py:50`, `server-backend/app/core/dependencies.py:166-206,258-266` | Tenant check is enforced, **but** `PERMISSIONS_MODE="warn"` lets unauthorized module requests succeed, and `has_permission`/`is_admin_or_staff_user` permit all active users |
| Candidate may have multiple applications within a tenant | WIRED | `server-backend/app/routes/job_openings.py:199-215`, `docs/multi-tenant-job-portal-plan.md:240` | Multiple job applications link to same candidate profile |
| Candidate profiles and job applications are separate records | PARTIAL | `docs/multi-tenant-job-portal-plan.md:241`, `src/pages/CandidateDatabase.tsx`, `src/pages/Applications.tsx` | Applications sit in `job_applications`, while candidate profile still shares `resumes` collection (`candidates` + `candidate_documents` migration deferred per plan) |
| Only approved & published jobs visible on public career pages | WIRED | `server-backend/app/routes/job_openings.py:100-115,149-160` | `_accepting_opening` and public list enforce open/published/active checks |
| Application stage changes recorded in history | WIRED | `server-backend/app/services/pipeline_service.py:374-393`, `server-backend/app/routes/pipeline.py:165-172` | Writes `application_history` & `audit_logs` |
| Interview evaluations associated with interview & application | WIRED | `server-backend/app/routes/evaluation.py:140-165` | Bound to `interview_id` & user |
| AI extraction, skill match & ranking are advisory and reviewable | WIRED | `src/pages/Applications.tsx:156-189`, `src/careers/ApplyPage.tsx:469-475`, `server-backend/app/services/skill_intelligence_service.py` | Candidate & HR can inspect/override; no auto-rejection |
| Duplicate candidate records reviewed before merging | WIRED | `src/pages/CandidateDatabase.tsx:808-913`, `server-backend/app/routes/candidates.py:131-147` | Duplicate groups modal requires manual review & primary selection |
| Tenant config does not alter another tenant's data/settings | WIRED | `server-backend/app/routes/job_openings.py:735-740`, `server-backend/app/routes/branding.py:41-48` | Tenant changes isolated to `user["company_id"]` |
| Disabled tenants blocked from accessing tenant services | WIRED | `server-backend/app/core/dependencies.py:143-144`, `server-backend/app/routes/career_page.py:83-84`, `server-backend/app/routes/job_openings.py:158-159` | Login, JWT resolution & public careers reject disabled/archived companies; Super Admin still allowed (`with system_scope()`) |

---

### §6 Data Isolation & Security Requirements

| Requirement | Status | Evidence (file:line) | Notes |
|---|---|---|---|
| Tenant-aware data model (`company_id` / `tenant_id`) | WIRED | `server-backend/app/core/dependencies.py:146`, `docs/multi-tenant-job-portal-plan.md:16` | Shared DB with tenant context |
| Derive tenant from auth identity; never trust client tenant ID | WIRED | `server-backend/app/core/dependencies.py:131-152`, `server-backend/app/routes/job_openings.py:276` | Route explicitly documents `company_id` query param is ignored |
| Validate tenant ownership on every tenant-scoped API | WIRED | `server-backend/app/core/dependencies.py:131-152`, `server-backend/app/routes/job_openings.py:636,686,737` | Verified across company-scoped services & routes |
| Tenant-scoped DB queries (or RLS) | WIRED | `server-backend/app/core/dependencies.py:146`, `docs/multi-tenant-job-portal-plan.md:69-70` | `TenantScopedDatabase` applies filter (no PostgreSQL RLS since MongoDB is used) |
| Store resumes/documents securely with tenant access control | WIRED | `server-backend/app/core/config.py:67-70` | Private storage / S3 ACL defaults to `"private"` |
| Signed or controlled file access (no public resume URLs) | WIRED | `server-backend/app/core/config.py:69-70`, `src/pages/Candidate360.tsx` | Expiring signed links (`FILE_LINK_TTL_MINUTES = 60`) |
| Role-based access control | PARTIAL | `server-backend/app/core/config.py:50`, `server-backend/app/core/dependencies.py:249-285` | RBAC matrix implemented, **but** `PERMISSIONS_MODE = "warn"` prevents 403 rejection on module routes |
| Secure auth, password hashing & session/token controls | PARTIAL | `server-backend/app/core/security.py:13-64`, `src/pages/Login.tsx:216` | `bcrypt` + JWT access/refresh works, **but** no token revocation list, `session_timeout_minutes` is unread, and no Forgot Password reset flow |
| Support MFA and enterprise SSO | PARTIAL | `src/pages/Login.tsx:220-250`, `src/components/CompanySettings.tsx:372-427`, `server-backend/app/routes/auth.py:112-196` | TOTP MFA enrolment & login verify work; `POST /auth/mfa/disable` has no UI; **SSO (OIDC/SAML) is missing** |
| Record sensitive admin & recruitment actions in audit logs | PARTIAL | `server-backend/app/routes/job_openings.py:480`, `server-backend/app/services/interview_service.py` | Audited on most endpoints, **except** `InterviewService` scheduling/reschedule/cancel never writes audit logs |
| Validate & securely process uploaded files | PARTIAL | `server-backend/app/utils/validators.py:15-27` | Size & extension validated, **but** ignores `platform_settings.allowed_resume_types` and has no AV scanning |
| Retention, deletion & privacy workflows | PARTIAL | `server-backend/app/routes/operations.py:31-84`, `server-backend/app/core/lifespan.py` | Manual Dry-Run/Apply works; automated retention cron is unscheduled (`lifespan.py`), and `POST /operations/candidates/{id}/delete-request` is `BACKEND ONLY` |

---

## 4. "Not in the Loop" Problems

### 4.1 Events That Should Trigger Actions But Don't
1. **Application submission ignores job notification settings & confirmation email** — `JobEditor` saves `notify_emails` and `send_candidate_confirmation`, yet `ApplicationService.submit()` (`server-backend/app/services/application_service.py:497-594`) never reads either field, sends no confirmation email to the applicant, and only dispatches an in-app notification to `"candidates:edit"`.
2. **Pipeline stage moves send zero notifications or automated emails** — `PipelineService.move_candidate_stage()` (`server-backend/app/services/pipeline_service.py:374-393`) writes `application_history` and `audit_logs`, but does not notify recruiters/hiring managers or trigger any `MailTemplates` / `automation-templates` candidate email.
3. **Profile edits, merges, and application corrections never recalculate skills** — Saving skill weights (`server-backend/app/services/skill_intelligence_service.py:165-187`), submitting evaluations (`evaluation_service.py:284-288`, `interview_service.py:624-625`), and initial resume parsing (`resume_service.py:379-380`) trigger skill recalculation, **but** candidate profile updates (`candidate_service.py:490-555`), duplicate merges (`candidate_service.py:705-803`), and `apply_corrections` (`application_service.py:703-736`) do not call `recalculate_skills_for` / `recalculate_candidate_skills`.
4. **Job approve/reject/publish/close send no notifications** — `JobManagementService` (`server-backend/app/services/job_management.py:483-495`) notifies `"jobs:approve"` on submission for approval, **but** approving, rejecting, publishing, or closing triggers zero notifications to the job creator or hiring manager.
5. **Interview scheduling, rescheduling, and cancelling bypass audit & email logs** — `InterviewService` sends `.ics` emails and notifies panel members (`server-backend/app/services/interview_service.py`), **but** never calls `record_audit()` and never logs outgoing emails to `notification_logs`.
6. **Candidate 360° "Approve Profile" does nothing** — Clicking `"Approve Profile"` in `src/pages/Candidate360.tsx:713-719` fires `toast("Profile verified and marked approved.", "success")` with zero backend API call.
7. **Interview Calendar click / "View" does nothing** — `src/pages/InterviewCalendar.tsx:91,262,365,482,493` calls `setSelected(iv)` while destructuring `const [, setSelected] = useState(...)`, discarding the selection.

### 4.2 Background Jobs / Schedulers Never Started or Fabricated
1. **Only `interview_reminders` runs in `lifespan.py`** — `server-backend/app/core/lifespan.py:114-124` starts `start_reminder_loop(db)` only; no nightly retention, monthly meter reset, or audit rotation loop exists.
2. **`HealthService` fabricates 3 background job statuses** — `server-backend/app/services/health_service.py:91-128` returns synthetic `"last_status": "success"` at timestamp `now` for `data_retention_nightly`, `monthly_usage_meter_reset`, and `audit_log_rotation` despite those jobs never running.
3. **No pending-evaluation reminder loop** — `server-backend/app/services/interview_reminders.py` only covers upcoming interview reminders (24h/1h) and never notifies interviewers about overdue evaluation forms (SRS §4.21).

### 4.3 `BACKEND ONLY` Endpoints & Unlinked Screens
1. **Offer Management (`GET/POST /api/v1/ats/offers`, `PATCH /api/v1/ats/offers/{id}/status`)** — `server-backend/app/routes/ats_operations.py:198-224`, `src/utils/atsApi.ts`, zero routes/menus in `src/App.tsx`.
2. **Onboarding Checklists (`GET /api/v1/ats/onboarding`, `PUT /api/v1/ats/onboarding/{id}`)** — `server-backend/app/routes/ats_operations.py:227-241`, `src/utils/atsApi.ts`, zero routes/menus.
3. **Legacy Scorecards (`GET/POST /api/v1/ats/scorecards`)** — `server-backend/app/routes/ats_operations.py:182-195`, `src/utils/atsApi.ts`, zero routes/menus.
4. **Automation Templates (`GET /api/v1/ats/automation-templates`, `PUT /api/v1/ats/automation-templates/{id}`)** — `server-backend/app/routes/ats_operations.py:244-258`, `src/utils/atsApi.ts`, zero routes/menus.
5. **Tracking Link Generator (`POST /api/v1/ats/candidates/{id}/tracking-link`)** — `server-backend/app/routes/ats_operations.py:261-267`, `src/utils/atsApi.ts` (public viewer `CandidateTracker.tsx` `/track/:token` exists, but staff cannot generate/copy links).
6. **Evaluation Form Builder (`GET/POST /api/v1/evaluation-forms`)** — `server-backend/app/routes/evaluation.py:115-135`, `src/utils/phase8Api.ts:145-154` (never called).
7. **Admin Evaluation Reopen (`POST /api/v1/interviews/{id}/evaluations/{user_id}/reopen`)** — `server-backend/app/routes/evaluation.py:167-180` (never called in `InterviewEvaluations.tsx`).
8. **Skill Match & Candidate Skill Endpoints (`GET /api/v1/skills/match`, `GET/PUT/POST /api/v1/skills/candidate/{id}...`)** — `server-backend/app/routes/skill_intelligence.py:72-113`, `src/utils/skillIntelligenceApi.ts` (never called in UI).
9. **GDPR Deletion Request (`POST /api/v1/operations/candidates/{id}/delete-request`)** — `server-backend/app/routes/operations.py:65-84` (no UI button).
10. **Email Notification Logs (`GET /api/v1/notifications/logs`)** — `server-backend/app/routes/notifications.py:65-81` (no UI log viewer).
11. **User Self-Edit / Password Change / MFA Disable / Register (`PUT /api/v1/users/me`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/mfa/disable`, `POST /api/v1/auth/register`)** — `server-backend/app/routes/users.py:40-52`, `server-backend/app/routes/auth.py:34-48,94-106,179-196` (unreachable from `TopHeader` or `CompanySettings`).
12. **Unlinked UI Route (`/resume-templates`)** — Routed in `src/App.tsx:139` and breadcrumbs in `src/components/shell/navigation.tsx:190`, but absent from `COMPANY_NAV` (`navigation.tsx:81-143`).

### 4.4 Frontend Broken Links & Calls to Wrong / Non-Existent URLs
1. **`CandidateDatabase` omits `${BASE_URL}` on `/users`** — `src/pages/CandidateDatabase.tsx:115` calls `apiFetch("/users")`, fetching frontend HTML instead of `/api/v1/users`, leaving `companyUsers` empty and breaking Bulk Assign Owner (`:946-978`).
2. **`InterviewEvaluations` calls legacy stage endpoint** — `src/pages/InterviewEvaluations.tsx:149` calls `PATCH ${BASE_URL}/ats/candidates/${selected.candidate_id}/stage` (`ats_operations.py:110`) instead of `PATCH /api/v1/pipeline/applications/{id}/stage` (`pipeline.py:127`).
3. **`SuperAdminDashboard` dead quick links** — Links to `/users` (`:358`), `/settings/platform` (`:369`), `/plans` (`:391`), and `/audit` (`:520`), none of which exist in `src/App.tsx` (actual routes are `/settings`, `/platform/plans`, `/audit-log`, and no `/users` page).
4. **`PlatformSettingsView` dead links** — Links to `/plans` (`:468`) and `/audit` (`:501`) instead of `/platform/plans` and `/audit-log`.
5. **`CompanyDashboard` wrong destinations** — Job CTA links (`:106`, `:336`) go to `/jobs` (public `CareersPage`) instead of `/job-openings`, and `"View All Candidates"` (`:437`) goes to `/pipeline` instead of `/database`.

### 4.5 Permissions Disabled or Mismatched Between UI and Server
1. **`PERMISSIONS_MODE` defaults to `"warn"`** — `server-backend/app/core/config.py:50` and `dependencies.py:258-266` log missing `<module>:<action>` permissions without blocking requests.
2. **Legacy permission helpers grant broad access** — `has_permission()` (`dependencies.py:166-179`) and `is_admin_or_staff_user()` (`:182-206`) return `True` for any active user whose role is not `"restricted"` or `"guest"`.
3. **AI Settings tab exposed to non-superadmins** — `src/pages/Settings.tsx` renders the `ai_config` tab for company settings visitors, whereas `PUT /api/v1/settings/ai` (`server-backend/app/routes/settings.py:44-50`) requires `require_superadmin` and refuses Company Admins with 403.

### 4.6 Settings Saved But Never Read or Enforced
1. **`platform_settings.allowed_resume_types`** — Configured in `PlatformSettingsView` (`src/components/PlatformSettingsView.tsx:31`), ignored by `validate_file_extension` (`server-backend/app/utils/validators.py:15-27`) which checks static `ALLOWED_EXTENSIONS`.
2. **`platform_settings.security.session_timeout_minutes` & `default_language`** — Saved via `/operations/platform-settings`, ignored by `create_access_token()` (`server-backend/app/core/security.py:27-44`, uses `settings.ACCESS_TOKEN_EXPIRE_MINUTES`) and frontend UI respectively.
3. **`platform_settings.integrations` & `email_templates`** — Schema/UI toggle exists (`PlatformSettingsView.tsx:37-44`), but `integrations` flags have no runtime provider connectors and `email_templates` has no UI editor.
4. **`job_opening.notify_emails` & `send_candidate_confirmation`** — Saved by `src/pages/JobEditor.tsx`, never read by `ApplicationService.submit()` (`server-backend/app/services/application_service.py:497-594`).
5. **`tenant_settings.calendar_scheduling` & `duplicate_check` & `candidate_registration`** — `candidate_registration` is `disabled` in UI (`src/components/CompanySettings.tsx:353`), `calendar_scheduling` notes sync comes later (`:354`), and `duplicate_check` is documented as passive (`docs/multi-tenant-job-portal-plan.md:292-293`).

### 4.7 Duplicate / Split Subsystems Causing Drift
1. **Legacy `/api/v1/resumes` vs Phase 6 `/api/v1/candidates`** — `Upload.tsx`, `JDMatch.tsx`, and `ResumeTemplates.tsx` read/write `/resumes`, while `CandidateDatabase.tsx` and `Candidate360.tsx` read `/candidates`.
2. **Legacy `/api/v1/ats/*` vs `/api/v1/pipeline/*` + `/api/v1/evaluation-forms`** — Two stage systems, two scorecard/evaluation systems, and two audit log collections (`/api/v1/audit-logs` vs `/api/v1/ats/audit-logs`).
3. **Three email template mechanisms** — `/api/v1/templates` (`MailTemplates.tsx`), `/api/v1/ats/automation-templates` (`ats_operations.py`), and `platform_settings.email_templates` (`PlatformSettingsView.tsx:37`).


---

## 5. Found while running the app (verified)

Running every screen as Super Admin, Company Admin, Interviewer, Hiring Manager, Viewer and a candidate (demo data, permissions enforced) confirmed the items above and found these:

| # | Problem | Evidence | Fix |
|---|---|---|---|
| 1 | Candidate status page greets everyone as "Candidate" | `ats_operations_service.py` reads `parsed_data.name`; the parser writes `full_name` | Read `full_name` first |
| 2 | Candidate status page shows the old interview stage, not the pipeline stage (defaults to "Screening") | same function uses `manual_stage` / latest interview; ignores `job_applications.stage_id` | Use the application's pipeline stage |
| 3 | Interviewer's dashboard is the whole company dashboard (all candidates, company KPIs) | sign in as an interviewer → Dashboard | Show "my interviews / evaluations due" for interviewers |
| 4 | A new company cannot record an evaluation until someone clicks "Create the default criteria" | Interviews → Evaluation & Scores on a new company | Create default criteria when the company is created |
| 5 | Company Dashboard funnel and time-to-hire are invented (screened = 63.8% of total, trend always -18.2%) | `analytics_service.py:281-282, 488-490, 506-508` | Count real stages; compute real trend |
| 6 | Candidate Database "Bulk Assign Owner" calls `/users` on the website instead of the API | `CandidateDatabase.tsx:115` (`apiFetch("/users")` without `BASE_URL`) | Use `${BASE_URL}/users` |
| 7 | Super Admin dashboard buttons open pages that don't exist (`/users`, `/settings/platform`, `/plans`, `/audit`); Company Dashboard "View all jobs" opens the public careers list | `SuperAdminDashboard.tsx:358,369,391,520`, `PlatformSettingsView.tsx:468,501`, `CompanyDashboard.tsx:106,336` | Point to `/settings?tab=roles`, `/settings?tab=branding`, `/platform/plans`, `/audit-log`, `/job-openings` |
| 8 | Clicking an interview in the calendar does nothing | `InterviewCalendar.tsx:91` (`const [, setSelected]`) | Open the interview details |
| 9 | One interview record with an unexpected panel entry makes the whole Interviews list fail (500) | `interview_service.py:462` validates every row strictly | Skip/repair bad rows instead of failing the list |
| 10 | Legacy links `/evaluation/:id`, `/interview-dashboard`, `/client-feedback` only redirect | `App.tsx:143-157` | Fine to keep; remove from docs and menus |
