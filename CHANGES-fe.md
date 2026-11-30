# Frontend Changes (`CHANGES-fe.md`)

Note: Shell/terminal commands are disabled in this session, so `tsc`, build, and runtime checks were not executed.

## 1. Dead Links Fixed
- `src/pages/SuperAdminDashboard.tsx`:
  - `/users` -> `/settings?tab=roles`
  - `/settings/platform` -> `/settings?tab=branding`
  - `/plans` -> `/platform/plans`
  - `/audit` -> `/audit-log`
- `src/components/PlatformSettingsView.tsx`:
  - `/plans` -> `/platform/plans`
  - `/audit` -> `/audit-log`
- `src/pages/CompanyDashboard.tsx`:
  - Create Job Opening CTA: `/jobs` -> `/job-openings/new`
  - View All Jobs link: `/jobs` -> `/job-openings`
  - View All Candidates link: `/pipeline` -> `/database`
- Scanned `src/pages/`, `src/components/`, and `src/careers/` for remaining `navigate()`, `<Link to=...>`, and `href=` targets against `src/App.tsx`; no additional broken internal routes were found.

## 2. Interview Calendar Details Modal
- `src/pages/InterviewCalendar.tsx`:
  - Kept the `selected` state (`const [selected, setSelected] = useState<InterviewItem | null>(null)`) instead of discarding it.
  - Added a details modal rendered when an interview is clicked, displaying candidate name/email, status badge, job title, round number/type, viewer-localized date/time/duration, panel interviewers, and meeting link or location.
  - Added action buttons to open the candidate profile (`/candidates/:id` when `resume_id || candidate_id` exists) and open evaluation (`/interviews/evaluations?interview=<id>`).

## 3. Candidate Database Users Endpoint & Response Shape
- `src/pages/CandidateDatabase.tsx`:
  - Imported `BASE_URL` and replaced `apiFetch("/users")` with `apiFetch(\`${BASE_URL}/users\`)`.
  - Updated response parsing to extract `data?.data?.users` (with fallback to `data?.data?.items` / `data?.data`) to match `GET /api/v1/users` so Bulk Assign Owner populates company users.

## 4. Interviewer Dashboard
- `src/pages/InterviewerDashboard.tsx` (new):
  - Fetches `/users/me` and `getInterviews({ limit: 500 })`, filters to interviews assigned to the signed-in user (primary interviewer or panel member).
  - Displays **My interviews** (today's and upcoming scheduled sessions with meeting links, candidate link, and Evaluate button) and **Evaluations to submit** (completed/past sessions without a submitted evaluation by the signed-in user, verified via `getPanelView(interview.id)`), linking each to `/interviews/evaluations?interview=<id>`.
- `src/pages/Dashboard.tsx`:
  - Routes `interviewer` role (when not in Super Admin platform mode) to `InterviewerDashboard`, keeping `SuperAdminDashboard` and `CompanyDashboard` unchanged for other roles.

## 5. Header Profile & Change Password Modals
- `src/components/TopHeader.tsx`:
  - Added **My profile** and **Change password** actions to the user menu.
  - **My profile** modal loads `GET ${BASE_URL}/users/me` (displaying name, email, role, phone) and saves `full_name` and `phone` via `PUT ${BASE_URL}/users/me`, updating `localStorage` and the header name.
  - **Change password** modal validates current, new (>= 6 chars), and confirm password, submitting `{ old_password, new_password }` to `POST ${BASE_URL}/auth/change-password`.
  - Also gated the **Settings** dropdown link with `allowed(getStoredUser(), 'settings')`.

## 6. Forgot Password & Reset Password Flow
- `src/pages/Login.tsx`:
  - Replaced static `"Forgot your password? Ask your company administrator to reset it."` text with a **Forgot password?** link to `/forgot-password`.
  - Added display support for navigation success messages (`location.state.message`) on the sign-in card.
- `src/pages/ForgotPassword.tsx` (new):
  - Submits `{ email }` to `POST ${BASE_URL}/auth/forgot-password` and always shows `"If an account exists for that email, we've sent a reset link."`.
- `src/pages/ResetPassword.tsx` (new):
  - Reads `?token=...` query parameter, validates new + confirm password, and posts `{ token, new_password }` to `POST ${BASE_URL}/auth/reset-password`; redirects to `/login` with a success message on success or displays the server error message.
- `src/App.tsx`:
  - Registered `/forgot-password` and `/reset-password` as public routes alongside `/login` and `/accept-invite`.

## 7. Candidates Submenu — Resume Templates
- `src/components/shell/navigation.tsx`:
  - Added `{ label: "Resume Templates", path: "/resume-templates", perm: "upload" }` to the Candidates submenu with the same permission as Upload Resumes.

## 8. Permission-Gated UI Actions (Read-Only / Viewer Safety)
- `src/components/shell/navigation.tsx`:
  - Updated `Jobs & Openings` parent permission to `jobs:view` (with `upload` legacy fallback in `allowed()`), added `perm: "jobs:create"` on `Create Job Opening`, added `perm: "pipeline:edit"` on `Stage Configuration`, ensured empty permissions on an explicit `viewer` role do not grant access, and exported `getStoredUser()`.
- `src/components/ProtectedRoute.tsx`:
  - Added `/resume-templates` (`upload`) and `/job-openings/new` (`jobs:create`) to `ROUTE_PERMISSION_MAP`, handled `superadmin` / `is_superadmin`, and avoided treating `viewer` with empty permissions as full access.
- `src/pages/CompanyDashboard.tsx`:
  - Hid **Create Job Opening** button unless `allowed(currentUser, "jobs:create")`.
- `src/pages/JobOpenings.tsx`:
  - Updated `useJobPermissions()` to recognize `is_superadmin` and prevent `viewer` with empty permissions from getting full permissions; hid bulk selection checkboxes when the user has neither `publish` nor `remove` permissions.
- `src/pages/CandidateDatabase.tsx`:
  - Gated **Duplicates Found**, duplicate merge card/button, **Export CSV**, table selection checkboxes, and bulk actions toolbar (**Add Tag**, **Assign Owner**, **Export**) by `candidates:edit` / `candidates:export`.
- `src/pages/RecruitmentPipeline.tsx`:
  - Treated explicit `viewer` role as read-only and hid `+ Add Candidate` unless `!isViewer && allowed(currentUser, "upload")`.
- `src/pages/InterviewPanels.tsx`:
  - Gated **Create Interview Panel**, row Edit/Duplicate/Activate/Delete buttons, and the default panel-creation sidebar using `interviews:create`, `interviews:edit`, and `interviews:delete`.
