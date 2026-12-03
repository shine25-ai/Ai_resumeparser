# HireLogics User Manual

HireLogics is a multi-tenant recruitment platform and AI resume parser. Teams use it to publish jobs on a branded careers website, collect verified candidate applications, parse resumes with AI, score candidate fit against job descriptions, collaborate on interviews and weighted scorecards, and track hiring from intake to offer.

---

## 1. Introduction

### 1.1 How Companies and Workspaces Work

HireLogics separates each client organization into an isolated **Company Workspace**:

- **Data isolation:** Every job opening, candidate profile, application, interview schedule, email configuration, branding theme, and audit log belongs to one company. Staff in Company A cannot see or edit Company B's data.
- **Branded access:** Each company gets a unique URL slug (for example, `acme`), its own sign-in URL (`/:company/login`), and its own public careers page (`/careers/:company` or a custom domain such as `careers.acme.com`). The default workspace also serves the legacy `/jobs` URL.
- **Platform vs. Company Mode (Super Admin):** A **Super Admin** signs into the platform layer to manage tenants, subscription plans, and global defaults. From the sidebar workspace switcher, a Super Admin can click **Open workspace** on any company to step inside that company's workspace, and click **Back to the platform** when finished.

### 1.2 The 8 Staff Roles

HireLogics ships with eight built-in roles (plus custom roles created by a Company Admin):

| Role | Who uses it | Primary focus |
| --- | --- | --- |
| **Super Admin** | Platform operator / vendor admin | Creates companies, manages plans and quotas, configures platform settings, switches into workspaces for support, reads platform audit logs. |
| **Company Admin** | Organization owner / IT lead | Full control over a single company workspace, including creating and editing custom **Roles** and permission matrices. |
| **HR Admin** | Head of HR / HR Operations | Manages team users, invitations, SMTP email, templates, branding, career page publishing, integrations/API keys, audit logs, job approvals, and deletions. |
| **HR User** | HR Coordinator / Sourcer | Uploads resumes in bulk, edits candidate records, schedules/reschedules interviews, manages interview panels, sends interview emails. |
| **Recruiter** | Talent Acquisition / Recruiter | Creates, edits, and publishes job openings, runs JD Match, moves candidates across Kanban pipeline stages, exports candidate lists, views reports. |
| **Hiring Manager** | Department / Team Lead | Approves job openings, reviews matched candidates, moves candidates across pipeline stages, and submits interview evaluations. |
| **Interviewer** | Technical / Panel Evaluator | Views assigned interviews and calendar schedules, opens Candidate 360 profiles, and submits ratings, strengths/weaknesses, and hiring verdicts. |
| **Viewer** | Stakeholder / Auditor | Read-only access to dashboards, candidate profiles, applications, JD Match, skills, interviews, pipeline, career page, and analytics (no edits or exports). |

### 1.3 Role Permissions Matrix

Permissions are enforced across 14 modules in the backend (`PERMISSIONS_MODE=enforce`) and control which actions succeed.

| Module | Super Admin | Company Admin | HR Admin | Recruiter | HR User | Hiring Manager | Interviewer | Viewer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Companies & Plans** (Platform) | Full | — | — | — | — | — | — | — |
| **Dashboard** | View | View | View | View | View | View | View | View |
| **Jobs** (`jobs`) | All | All | All | View, Create, Edit, Publish | View | View, Approve | — | View |
| **Candidates** (`candidates`) | All | All | All | View, Create, Edit, Export | View, Create, Edit | View | View | View |
| **Pipeline** (`pipeline`) | All | All | All | View, Edit | View | View, Edit | — | View |
| **Interviews** (`interviews`) | All | All | All | All (View, Create, Edit, Delete) | View, Create, Edit | View | View | View |
| **Evaluations** (`evaluations`) | All | All | All | View | View | View, Create, Edit | View, Create, Edit | View |
| **Skills** (`skills`) | All | All | All | View | View | View | View | View |
| **Career Page** (`career_page`) | All | All | All | View | — | — | — | View |
| **Reports** (`reports`) | All | All | All | View | — | View | — | View |
| **Users** (`users`) | All | All | All | — | — | — | — | — |
| **Roles** (`roles`) | All | All | View only | — | — | — | — | — |
| **Settings** (`settings`) | All | All | All | View (API only) | View (API only) | — | — | — |
| **Masters** (`masters`) | All | All | All | View | View | View | View | View |
| **Audit Logs** (`audit_logs`) | All (Platform + Company) | View, Export | View, Export | — | — | — | — | — |

> **Sidebar navigation note:** In the web app, the **Jobs & Openings** menu requires the `upload` page key (derived from `candidates:create`), so `Viewer` and `Hiring Manager` do not see **Jobs & Openings** in their sidebar even though they can open `/job-openings` directly or from dashboard links. Similarly, **Company Users** and **Settings** require `settings:edit` (`HR Admin`, `Company Admin`, or `Super Admin`).

---

## 2. Getting Started

### 2.1 Signing In

[SCREENSHOT: sign-in]

[SCREENSHOT: company-sign-in]

- **Purpose:** Authenticate staff users into their company workspace or the Super Admin platform view.
- **How to reach it:** Open `/login` (general sign-in) or `/:company/login` (company-branded sign-in showing your company logo and name). Unauthenticated visits to any protected page redirect here automatically.
- **Fields and what they mean:**
  - **Email address / Work email:** Your registered staff email address.
  - **Password:** Your account password (click the eye icon to toggle visibility).
- **Actions and buttons:**
  - **Sign In:** Verifies credentials. If MFA is enabled or required by policy, the 2FA verification/setup card opens next; otherwise you land on **Dashboard** (`/`).
- **Tips and common errors:**
  - Repeated failed attempts are rate-limited (`10` attempts per email and `50` attempts per IP every `15` minutes by default). Wait the indicated minutes before trying again.
  - If your account was deactivated by an admin, sign-in is blocked with an inactive account message.

### 2.2 Accepting a Team Invitation

[SCREENSHOT: accept-invite]

- **Purpose:** Activate a new staff account from an email invitation sent by your administrator.
- **How to reach it:** Click the invitation link in your email (`/accept-invite?token=...`).
- **Fields and what they mean:**
  - **Email / Company / Role (read-only):** Pre-filled from the invitation token.
  - **Full Name:** Your display name shown across interviews, notes, and audit logs.
  - **Password / Confirm Password:** Set a strong password for future sign-ins.
- **Actions and buttons:**
  - **Create Account & Sign In:** Activates your user record and signs you directly into the workspace.
- **Tips and common errors:** If the invitation has expired or was revoked in **Company Users > Pending Invitations**, ask your HR Admin to click **Resend**.

### 2.3 Two-Factor Authentication (MFA / TOTP)

MFA is **off by default** (`require_mfa_superadmin` and `require_mfa_all_staff` start disabled).

[SCREENSHOT: mfa-verify-modal]

[SCREENSHOT: mfa-setup-modal]

#### How to turn MFA on for your own account
1. Open **Settings > Company Settings** (`/settings?tab=company`) — for HR Admin / Company Admin — or request an admin if Settings is hidden for your role.
2. Scroll to **Two-Factor Authentication (TOTP)** and click **Set Up 2FA**.
3. Scan the **QR code** with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password) or copy the **Manual secret**.
4. Save or download your **10 single-use backup codes** in a safe place.
5. Enter the current 6-digit code from your app and click **Confirm & Enable 2FA**.

#### Signing in with MFA (or when company/platform policy enforces MFA)
- If your account already has MFA enabled, `/login` asks for a **6-digit authenticator code** (or a single-use backup code) and **Verify & Sign In**.
- If your **Company Admin** or **Super Admin** turns on mandatory MFA and you have not enrolled yet, signing in launches **First-Time MFA Setup** inline: scan the QR code, store the 10 backup codes, enter your first 6-digit code, and click **Confirm & Sign In**.
- To turn MFA off (only allowed when policy does not require it for your role), click **Disable 2FA** in **Company Settings** and confirm with a current 6-digit code.

### 2.4 Forgot Password & Resetting Passwords

There is **no self-service Forgot Password email link** on `/login`. The login screen displays: *"Forgot your password? Ask your company administrator to reset it."*

- **How to reset a colleague's password (HR Admin / Company Admin):** Go to **Company Users** (`/settings?tab=roles`) > **User Accounts & Roles**, click **Edit** on the user row, type a new **Password** (leave blank when editing other fields), and click **Update User**.
- **How to reset a Company Admin password (Super Admin):** Go to **Companies > All Companies** (`/companies`) and use the company admin reset/invite action.

### 2.5 Top Header, Profile & Navigation Shortcuts

Every staff screen includes the left **Sidebar** and **TopHeader**:
- **Search / Command Palette (`Ctrl+K` / `⌘ K`):** Jump directly to screens or open quick actions.
- **Notifications (Bell icon):** Shows unread hiring, interview, and pipeline alerts; click to mark read or open the linked record.
- **Help (`?`):** Opens quick guidance links.
- **Profile Menu (top-right avatar):** Opens **Settings** or **Logout** (plus light/dark theme toggle when enabled).

---

## 3. Super Admin

### 3.1 Platform Dashboard

[SCREENSHOT: platform-dashboard]

- **Purpose:** Monitor tenant health, active subscriptions, total jobs, candidates, and recent platform activity.
- **How to reach it:** **Sidebar > Dashboard** (`/`) while in Platform mode.
- **Fields and metrics:** Platform KPI cards (Active Companies, Users, Open Jobs, Total Candidates), recent companies list, and workspace quick links.
- **Actions and buttons:**
  - **Open workspace:** Switch directly into a tenant's workspace.
  - **Create Company:** Shortcut to `/companies/new`.
  - **Plans & Billing:** Shortcut to `/platform/plans`.

### 3.2 All Companies

[SCREENSHOT: companies-list]

- **Purpose:** Manage all tenant workspaces on the platform.
- **How to reach it:** **Sidebar > Companies > All Companies** (`/companies`).
- **Fields:** Search input, status filter (`ACTIVE`, `INACTIVE`, `SUSPENDED`), plan badge, usage counts (users, open jobs, candidates), and Company Admin contact.
- **Actions and buttons:**
  - **Open Workspace:** Calls `POST /auth/switch-company`, issues tenant tokens, logs `workspace.opened` in both platform and company audit logs, and reloads into the tenant's Dashboard.
  - **Edit:** Update company name, slug, status, plan, or custom quota overrides.
  - **Invite / Reset Admin:** Send a fresh invite or reset credentials for the company administrator.
  - **Create Company:** Navigate to `/companies/new`.

### 3.3 Create Company

[SCREENSHOT: company-create]

- **Purpose:** Provision a new company workspace and its first Company Admin account.
- **How to reach it:** **Sidebar > Companies > Create Company** (`/companies/new`).
- **Fields and what they mean:**
  - **Company Name & Slug:** Display name and URL slug (`a-z`, `0-9`, `-`) used for `/:company/login` and `/careers/:company`.
  - **Plan:** Subscription tier determining default user/job/candidate/AI-parse limits.
  - **Initial Company Admin (Name, Email, Password / Invite toggle):** Creates the tenant's first `admin` user.
  - **Plan Overrides (optional):** Custom quota caps above or below the selected plan.
- **Actions and buttons:**
  - **Create Company:** Provisions the workspace, seeds default masters/skills/pipeline stages, and sets up the Company Admin.
- **Common errors:** Duplicate slug or duplicate admin email returns a validation error; pick a unique slug.

### 3.4 Plans & Billing

[SCREENSHOT: platform-plans]

- **Purpose:** Configure subscription tiers and usage quotas enforced across workspaces.
- **How to reach it:** **Sidebar > Companies > Plans & Billing** (`/platform/plans`, also available in the sidebar when inside a company).
- **Fields and what they mean:** Plan name, active tenant count, limits (max users, max active jobs, max candidates, monthly AI parses, storage), and feature toggles (Careers Page, Custom Domain, API Keys, MFA policy).
- **Actions and buttons:**
  - **Edit Plan:** Opens quota and feature inputs for that tier.
  - **Save Changes:** Applies updated plan defaults.
  - Note: Online payment checkout is not active yet (*"Online payments come later."*).

### 3.5 Platform Settings, Users & Audit Logs

- **Platform Users (`Sidebar > Users`, `/settings?tab=roles`):** Manage platform Super Admin accounts.
- **Platform Settings (`Sidebar > Platform Settings`, `/settings?tab=branding`):** Set platform branding, default MFA enforcement policies (**Require MFA for Super Admins**, **Require MFA for all staff**), and default data retention (`Settings > AI Configuration` also allows Super Admin to update global AI credentials via `PUT /settings/ai`).
- **Master Data (`Sidebar > Master Data`, `/settings?tab=masters`):** Maintain global master values.
- **Audit Logs (`Sidebar > Audit Logs`, `/audit-log`):** Filter by `Platform log` or `This company's log`, export CSV, and inspect field-level `From -> To` diffs.

---

## 4. Company Admin

### 4.1 Company Recruitment Dashboard

[SCREENSHOT: company-dashboard]

- **Purpose:** Daily hiring overview for your company workspace.
- **How to reach it:** **Sidebar > Dashboard** (`/`).
- **Fields and metrics:** Total Candidates, Active Job Openings, Scheduled Interviews, Average Match Score, Pipeline Stage Funnel, Upcoming Interviews, and Recent Activity feed.
- **Actions and buttons:** Quick navigation cards (Upload Resumes, Create Job Opening, Open Pipeline, View Interviews) and Command Palette (`Ctrl+K` / `⌘ K`).

### 4.2 Company Settings & Two-Factor Authentication

[SCREENSHOT: settings-company]

- **Purpose:** Manage organization profile, workspace feature switches, retention policy, and personal 2FA.
- **How to reach it:** **Sidebar > Settings > Company Settings** (`/settings`).
- **Fields and what they mean:**
  - **Company Name, Industry, Timezone, Address, Contact Email:** Used on interview invites (timezone is shown on scheduling forms) and workspace headers.
  - **Feature toggles:** Enable/disable workspace modules. *(Note: Candidate Registration switch displays "Candidates apply with an email code; accounts come later", and Interview Calendar sync displays "sync comes later".)*
  - **Two-Factor Authentication (TOTP):** **Set Up 2FA** / **Disable 2FA**.
- **Actions and buttons:**
  - **Save Changes:** Persists company settings and records an audit entry.

### 4.3 Custom Roles & Permission Matrix

[SCREENSHOT: role-editor-modal]

Only **Company Admin** (and **Super Admin**) can create, edit, or delete custom **Roles** (`roles:create`, `roles:edit`, `roles:delete`).

- **Purpose:** Define custom staff roles with exact module-level permissions.
- **How to reach it:** **Sidebar > Company Users** (`/settings?tab=roles`) > **Roles / Matrix Permissions** > **+ Create Role** or **Edit**.
- **Fields and what they mean:**
  - **Role Name & Description:** Shown in invite and user dropdowns.
  - **Permission Matrix Checkboxes:** 14 modules (`dashboard`, `jobs`, `candidates`, `pipeline`, `interviews`, `evaluations`, `skills`, `career_page`, `reports`, `users`, `roles`, `settings`, `masters`, `audit_logs`) with actions (`view`, `create`, `edit`, `delete`, `publish`, `approve`, `export`).
- **Actions and buttons:**
  - **Save Role:** Stores the permission set and updates any users assigned to that role.
- **Tips:** Give hiring leads `jobs:approve` + `evaluations:create/edit` without exposing `settings:edit` or `audit_logs:view`.

---

## 5. HR Admin

### 5.1 Company Users, Invitations & Accounts

[SCREENSHOT: company-users-roles]

[SCREENSHOT: user-invite-modal]

[SCREENSHOT: user-account-modal]

- **Purpose:** Add staff members, send email invitations, reset passwords, assign departments/roles, and deactivate leavers.
- **How to reach it:** **Sidebar > Company Users** (`/settings?tab=roles`).
- **Tabs & Fields:**
  - **Team Directory / User Accounts & Roles:** Search box, Role filter, **+ Add User**, **Edit**, **Delete/Deactivate**. Inside the User Account Modal: **Full Name**, **Email**, **Password** (leave empty on Edit unless resetting a forgotten password), **Role**, **Department** (from Master Data), and **Account Active Status** (`Active` / `Inactive`).
  - **Pending Invitations:** Click **Invite User**, enter **Email** and **Role**, and click **Send Invitation**. Shows pending tokens with **Resend** and **Revoke** actions.
- **Common errors:** Adding a user beyond your company's plan user limit returns a quota error; ask Super Admin to raise the limit or deactivate unused accounts.

### 5.2 Career Page Builder, Preview & Website Integration

[SCREENSHOT: career-page-builder]

[SCREENSHOT: careers-page-preview]

[SCREENSHOT: career-page-integrate]

- **Purpose:** Design your company's public careers site without writing code, preview drafts safely, connect a custom domain, or embed jobs onto your main corporate website.
- **How to reach it:**
  - Builder: **Sidebar > Career Page > Career Page Builder** (`/career-page`)
  - Embed & Domains: **Sidebar > Career Page > Add to Your Website** (`/career-page/integrate`)
- **Fields and sections in Builder:**
  - **Careers Page Live toggle & Public URL:** Turn public access on/off and copy `/careers/:slug`.
  - **Hero Section:** Headline, subheadline, banner background/image, CTA button label.
  - **Content Sections:** Company Story / About, Key Metrics, Perks & Benefits, Team Voices, Hiring Process steps, FAQ items, and SEO/Social metadata.
- **Actions in Builder:**
  - **Preview Draft:** Opens `/careers/:company/preview` in a preview frame with unpublished changes.
  - **Save Draft / Publish Changes:** Saves or pushes changes live.
- **Actions in Add to Your Website:**
  - **Method 1 (Link):** Copy direct Careers URL or `<a>` HTML link.
  - **Method 2 (2-Line Embed):** Copy `<div data-careers ...>` + `<script ...>` for WordPress, Wix, Squarespace, Webflow, Google Sites, or plain HTML. Options include `data-header="false"`, `data-footer="false"`, `data-manage-title="true"`.
  - **Method 3 (Web Apps):** Copy React or `window.CareersWidget.mount(...)` code.
  - **Method 4 (Custom Domain):** Add a custom domain (for example `careers.yourcompany.com`), copy the DNS **CNAME** and **TXT** verification records, and click **Verify Domain**.

### 5.3 Branding, Email Setup & Email Templates

[SCREENSHOT: settings-branding]

[SCREENSHOT: settings-email-setup]

[SCREENSHOT: settings-email-templates]

- **Branding (`/settings?tab=branding`):** Upload your company **Logo** and **Favicon**, set **Primary Color** and **Accent Color**, customize sign-in welcome text, and set a support email. These styles apply automatically to `/:company/login`, `/careers/:company`, and embedded career widgets. Click **Save Branding** to apply.
- **Purpose (Email Setup & Templates):** Configure outbound SMTP credentials so interview invites, OTP verification codes, invitations, and candidate updates send from your company domain.
- **How to reach it:** **Sidebar > Settings > Email Setup** (`/settings?tab=config`) and **Email Templates** (`/settings?tab=templates`).
- **Fields (Email Setup):** Provider preset (Gmail, Outlook/Office 365, Zoho, Amazon SES, Custom SMTP), **SMTP Host**, **Port**, **Security (TLS/SSL)**, **Sender Name**, **From Email**, **Username**, **Password / App Password**.
- **Fields (Email Templates):** Template list, **Subject**, **Body**, and placeholder tags such as `{{candidate_name}}`, `{{job_title}}`, `{{notes}}`.
- **Actions:** **Send Test Email**, **Save Configuration**, **Save Template**.

### 5.4 Interview Types, Master Data, Integrations & AI/App Settings

[SCREENSHOT: settings-interview-types]

[SCREENSHOT: settings-masters]

[SCREENSHOT: settings-integrations]

[SCREENSHOT: api-key-create-modal]

[SCREENSHOT: settings-ai-config]

[SCREENSHOT: settings-app-config]

- **Interview Types (`/settings?tab=interviewTypes`):** Add or edit interview round types (`Technical`, `HR`, `Managerial`, `Client round`, `Final round`) and default evaluation categories with percentage weights summing to `100%`.
- **Master Data (`/settings?tab=masters`):** Manage dropdown lists for **Departments**, **Locations**, **Sources**, **Rejection Reasons**, **Skills**, and **Employment Types**.
- **Integrations & API Keys (`/settings?tab=integration`):**
  - Click **Create API Key**, enter Name, Expiry, and Scopes, and click **Generate Key**. Copy the raw key immediately — it is displayed only once.
  - Configure outbound **Webhooks** (URL, signing secret, event triggers, and test delivery) or revoke old keys.
- **AI Configuration (`/settings?tab=ai_config`):** Inspect AI parser status and configure matching/parsing options (global key updates require Super Admin).
- **App Configuration (`/settings?tab=app_config`):** Adjust workspace UI defaults and pagination preferences.

### 5.5 Company Audit Log

[SCREENSHOT: audit-log]

- **Purpose:** Compliance trail showing who changed what, when, from which IP, with exact **From -> To** field values.
- **How to reach it:** **Sidebar > Audit Log** (`/audit-log`).
- **Fields and filters:** Search record or details, **By (name or email)**, **Record type** (`company`, `user`, `role`, `invitation`, `master`), **From** date, **To** date.
- **Actions:** Click any expandable row to inspect before/after field diffs; click **Refresh** or **Export CSV**.

---

## 6. HR User

### 6.1 Upload Resumes (Bulk AI Parser)

[SCREENSHOT: upload-resumes]

- **Purpose:** Upload one or many candidate resumes in bulk, parse structured profiles with AI, and automatically match them against an open job.
- **How to reach it:** **Sidebar > Candidates > Upload Resumes** (`/upload`).
- **Fields and what they mean:**
  - **Target Job Opening (optional):** Links uploaded candidates to a job and triggers automatic JD scoring.
  - **Source / Tags:** Label origin (for example `LinkedIn`, `Agency`, `Walk-in`).
  - **Dropzone:** Supports PDF, DOCX, DOC, TXT (and archive batches depending on server settings). Files undergo magic-byte validation (`%PDF`, ZIP/OLE signatures).
- **Actions and buttons:** Drag/select files -> monitor live progress badges (`Queued`, `Parsing`, `Completed`, `Duplicate`, `Failed`) -> click **View Candidate** to inspect the parsed profile.

### 6.2 All Candidates, Quick View, Edit & Duplicate Merge

[SCREENSHOT: candidate-database]

[SCREENSHOT: candidate-quick-view-drawer]

[SCREENSHOT: candidate-edit-modal]

[SCREENSHOT: candidate-duplicate-merge-modal]

- **Purpose:** Central searchable talent pool across uploaded resumes and public job applications.
- **How to reach it:** **Sidebar > Candidates > All Candidates** (`/database`).
- **Fields and filters:** Search by name, email, phone, or skill; filters for Role, Experience range, Location, Notice Period, Status, Source, and Tags. Switch between Table and Grid layouts.
- **Actions and buttons:**
  - **Click row / Eye icon:** Opens **Candidate Quick View Drawer** with summary, skills, contact details, and resume preview.
  - **Edit:** Opens **Edit Candidate Modal** to fix parsed contact info, CTC/ECTC, notice period, status, or custom tags.
  - **Duplicates / Find Duplicates:** Scans matching email/phone numbers and opens **Duplicate Merge Modal** so you can select the primary record and merge notes, resumes, and interviews safely.
  - **Bulk selection bar:** Export CSV (`Recruiter+` / `candidates:export`), Bulk Email, Assign to Job/Pipeline, or Delete (`HR Admin+`).

### 6.3 Applications Inbox, Candidate 360 & Resume Templates

[SCREENSHOT: applications]

[SCREENSHOT: candidate-360]

[SCREENSHOT: resume-templates]

- **Applications (`/applications`):** View inbound applications from `/careers/:company` or `/jobs` alongside verification status, screening question answers, and match scores.
- **Candidate 360 (`/candidates/:id`, legacy `/evaluation/:id` redirects here):** Full candidate profile with tabs for **Overview & Resume**, **Job Matches**, **Interviews & Evaluations**, and **Activity & Notes**. Lets you download original or formatted resumes, add notes, move pipeline stages, or launch **Schedule Interview**.
- **Resume Templates (`/resume-templates`):** Reached from Candidate 360 **Export Branded Resume** (not listed in the main sidebar). Choose a formatted template, toggle masked contact info/watermarks, edit sections live, and download PDF/DOCX.

### 6.4 Scheduling & Managing Interviews, Calendar & Panels

[SCREENSHOT: interviews-list]

[SCREENSHOT: schedule-interview-modal]

[SCREENSHOT: reschedule-interview-modal]

[SCREENSHOT: interview-send-mail-modal]

[SCREENSHOT: interview-cancel-modal]

[SCREENSHOT: interview-calendar]

[SCREENSHOT: interview-panels]

- **Interviews Management (`/interviews`):**
  - **Quick tabs:** `Today`, `Upcoming`, `Needs Feedback`, `All Interviews`.
  - **Filters:** Search (`candidate, role, interviewer...`), **Interview Type**, **Status** (`Scheduled`, `Completed`, `Rescheduled`, `Cancelled`), **Verdict**, and **Stage**.
  - **+ Schedule Interview:** Opens unified `InterviewForm` modal: pick **Candidate**, **Job title**, **Interview type**, **Round**, **Date**, **Time**, **Duration** (`30–120 min`), live **panel conflict check**, **Panel interviewers** (`Add interviewer`), optional **Client evaluators** (`Add client evaluator`), **Meeting link or place**, **Notes for the panel**, and collapsible **More details (optional)** (Meeting platform, Interview location, HR call verification, Job location/type, Candidate's requested date/time/role, Salary requested, Attach documents). Click **Schedule** to save.
  - **Row Action Menu:** **Join meeting**, **View candidate**, **Interview history**, **Give/Update feedback**, **Schedule next round**, **Reschedule and notify** (sets new slot + reason + auto-emails candidate & panel), **Edit details**, **Cancel interview** (opens Cancel confirmation modal), **Send email** (customize Candidate/Interviewer/Client recipients, select Mail Template, add `{{notes}}`, click **OK / Send Email**), and **Delete** (`Admin` / `Recruiter+`).
  - **Bulk bar:** Select multiple interviews for **Bulk Feedback Update** or **Email Summary**.
- **Interview Calendar (`/interviews/calendar`):** Month/Week/Day/List view with inline **Schedule Interview** panel selector and conflict detection (`ONLINE`, `IN_PERSON`, `TELEPHONIC`, showing company timezone).
- **Interview Panels (`/interviews/panels`):** Create and maintain reusable named interviewer panels (name, code, members) so schedulers can populate panel members in one click.

---

## 7. Recruiter

### 7.1 Job Openings & Job Templates

[SCREENSHOT: job-openings]

[SCREENSHOT: job-templates-view]

- **Purpose:** Create, organize, approve, and publish job requisitions to your Careers Page.
- **How to reach it:** **Sidebar > Jobs & Openings > All Job Openings** (`/job-openings`) and **Job Templates** (`/job-openings?view=templates`). *(HR Admin/Super Admin also see the Company Careers Bar at the top to copy the careers URL or toggle the careers page on/off.)*
- **Fields and filters:** Search by title/code, Status filter (`Draft`, `Pending Approval`, `Open`, `On Hold`, `Closed`), Department filter, applicant counts, and hiring manager.
- **Actions and buttons:**
  - **+ Create Job Opening:** Opens `/job-openings/new`.
  - **Row actions:** **Edit** (`/job-openings/:id/edit`), **Publish / Unpublish**, **Duplicate**, **Save as Template**, **Approve / Reject** (if approval workflow is active), **View Candidates**, or **Close Job**.

### 7.2 Create & Edit Job Opening, Import JD & Preview

[SCREENSHOT: job-editor-new]

[SCREENSHOT: job-editor-edit]

[SCREENSHOT: job-import-jd-modal]

[SCREENSHOT: job-preview-modal]

- **How to reach it:** **Sidebar > Jobs & Openings > Create Job Opening** (`/job-openings/new`) or click **Edit** on a job (`/job-openings/:id/edit`).
- **Fields and what they mean:**
  - **Basic info:** Job Title, Department, Location, Work Mode / Employment Type, Experience Min/Max, Compensation Range & Currency, Headcount / Openings.
  - **Skills & Description:** Required Skills, Preferred/Nice-to-have Skills, Summary, Responsibilities, Qualifications.
  - **Screening Questions:** Custom questions shown in Step 3 of the candidate Apply Form (text, yes/no, or choice).
  - **Interview Rounds:** Planned rounds, interview types, and durations used when scheduling interviews.
- **Actions and buttons:**
  - **Import JD from File:** Upload a PDF or DOCX job description to extract title, skills, and description fields with AI.
  - **Preview:** Opens the **Job Card Preview Modal** showing exactly how applicants will see the posting.
  - **Save as Draft / Submit for Approval / Publish:** Saves internally or publishes to `/careers/:company` and `/jobs` (requires `jobs:publish`).

### 7.3 JD Match & Skill Intelligence

[SCREENSHOT: jd-match]

[SCREENSHOT: skill-intelligence]

- **JD Match (`/jd-match`):** Select an existing Job Opening or paste custom JD text, adjust scoring weights or minimum score threshold, and click **Match Candidates**. Displays ranked fit percentages, matched vs. missing skills, and expandable AI explanations. From here you can shortlist candidates into the Pipeline or schedule an interview.
- **Skill Intelligence (`/skills`):** Visualizes the **Skill Matrix** across your candidate pool and roles so you can compare skill depth, gaps, and availability. HR Admins can also curate the skill taxonomy.

### 7.4 Recruitment Pipeline (Kanban), Stage Move, Analytics & Config

[SCREENSHOT: recruitment-pipeline]

[SCREENSHOT: pipeline-stage-move-modal]

[SCREENSHOT: pipeline-analytics]

[SCREENSHOT: pipeline-stages]

- **Pipeline (Kanban) (`/pipeline`):** Filter by Job Opening or search candidates. Drag candidate cards across stages (or use card action menu). Dropping into **Rejected**, **On Hold**, or **Offer** opens the **Stage Transition Modal** to record reason codes, notes, or offer salary/joining details before clicking **Confirm Move**.
- **Pipeline Analytics (`/pipeline?tab=analytics`):** Inspect stage-to-stage conversion percentages, bottlenecks, and average days spent in each stage.
- **Stage Configuration (`/pipeline?tab=stages`):** Reorder stages, add custom stages, configure colors and SLA day targets, and click **Save Pipeline**.

### 7.5 Reports & Analytics

[SCREENSHOT: analytics-reports]

- **Purpose:** Track hiring volume, funnel conversion, source effectiveness, time-to-hire, and recruiter throughput.
- **How to reach it:** **Sidebar > Reports & Analytics** (`/analytics`).
- **Tabs & Actions:** **Overview**, **Hiring Funnel**, **Sources & Channels**, **Time-to-Hire**, **Recruiter Performance**, and **Custom Reports** *(note: Custom Reports currently shows "Coming soon — custom report builder and saved report templates will appear here")*. Filter by date range/department and click **Export CSV** (`Recruiter` can view; `HR Admin+` has `reports:export`).

---

## 8. Hiring Manager

Hiring Managers collaborate on headcount approval, candidate shortlisting, and hiring decisions:

1. **Review & Approve Job Openings:** Open a pending requisition (`/job-openings` via direct link or notification) and click **Approve** or **Request Changes** (`jobs:approve`). *(Remember: `Jobs & Openings` is omitted from the Hiring Manager sidebar because it checks the `upload` key, so use Notifications, Search `Ctrl+K`, or `/job-openings`.)*
2. **Screen Pipeline Candidates:** Open **Candidates > All Candidates**, **Applications**, **JD Match**, and **Recruitment Pipeline** to inspect parsed resumes, AI fit scores, and drag/move candidates across stages (`pipeline:edit`).
3. **Evaluate Interviews:** Open **Interviews > Evaluation & Scores** (`/interviews/evaluations`) or assigned interviews on `/interviews` to submit weighted scorecards and hiring recommendations (`evaluations:create/edit`).
4. **Track Hiring Progress:** View **Reports & Analytics** (`/analytics`) and **Pipeline Analytics** (`/pipeline?tab=analytics`).

---

## 9. Interviewer

### 9.1 Viewing Assigned Interviews & Joining Meetings

- **Interviews (`/interviews` & `/interviews/calendar`):** Switch to **Today**, **Upcoming**, or **Needs Feedback** to see sessions assigned to you. Click **Join meeting** on online interviews or **View candidate** to inspect the candidate's resume in **Candidate 360** (`/candidates/:id`) before the call.

### 9.2 Submitting Interview Evaluations & Feedback

[SCREENSHOT: interview-feedback-modal]

[SCREENSHOT: interview-evaluations]

- **Purpose:** Record structured ratings, strengths, weaknesses, weighted skill category scores, and hiring recommendations after each round.
- **How to reach it:** Click **Give feedback** / **Update feedback** from `/interviews`, or open **Sidebar > Interviews > Evaluation & Scores** (`/interviews/evaluations`). *(Evaluators can also select multiple candidates and click **Bulk Feedback Update**.)*
- **Workspace Tabs inside Feedback Modal:**
  1. **Panel Feedback:** Switch between **Interviewer** and **Client** evaluator sections; set overall 1–5 rating, written feedback, strengths, weaknesses, and verdict (**Selected**, **Recommended**, **Strong Hire**, **Hire**, **Hold**, **Rejected**, etc.).
  2. **Skill Assessment:** Rate individual skills and weighted evaluation categories (configured per Interview Type).
  3. **Document & Notes:** Capture candidate-requested slot/role, **Salary requested**, **Final fit salary**, **Joining date**, general notes, and attach scorecard files; inspect prior rounds via the **Rounds Tracker**.
- **Actions and buttons:**
  - **Save Feedback / Save All:** Submits evaluation (`PUT /interviews/{id}/evaluations/me` enforces assignment per interviewer).
  - **Weightage Warning Modal:** If evaluated category weights do not total `100%`, you can click **Auto-Balance & Save**, **Go Back to Edit**, or **Save Anyway**.

---

## 10. Viewer

Viewer accounts provide safe, read-only visibility for executives, clients, or auditors:

- **Visible Sidebar Screens:**
  - **Dashboard** (`/`): Read company metrics and recent activity.
  - **Candidates** (`All Candidates`, `Applications`, `Candidate 360`, `JD Match`, `Skill Intelligence`): View parsed profiles, fit scores, and skill matrices (no upload, edit, merge, export, or delete).
  - **Interviews** (`Interviews`, `Interview Calendar`, `Interview Panels`, `Evaluation & Scores`): Read schedules and completed scorecards (no scheduling, rescheduling, cancelling, or submitting evaluations).
  - **Recruitment Pipeline** (`Pipeline (Kanban)`, `Pipeline Analytics`): View stages and funnel metrics (dragging cards or changing stage configuration is blocked).
  - **Career Page** (`Career Page Builder`, `Add to Your Website`): Inspect live careers setup (cannot edit or publish).
  - **Reports & Analytics** (`/analytics`): Inspect charts and dashboards (CSV export requires higher permission).
- **Restricted Areas:** **Settings**, **Company Users**, **Upload Resumes**, and **Audit Log** are hidden or blocked in `enforce` mode.

---

## 11. Candidate Journey (Public Portal)

### 11.1 Public Careers Page & Job Details

[SCREENSHOT: public-jobs-portal]

[SCREENSHOT: public-careers-portal]

[SCREENSHOT: public-company-careers]

[SCREENSHOT: public-job-redirect]

[SCREENSHOT: careers-job-detail-modal]

- **Where candidates land:**
  - Company-specific page: `/careers/:company` (or custom domain such as `careers.yourcompany.com`)
  - Default company / general links: `/jobs`, `/careers`, `/jobs/:jobId` (automatically opens `/jobs?job=:jobId`), or an embedded widget on the company's website (`/careers/:company/integrate` shows the agency guide `[SCREENSHOT: public-careers-integrate]`).
- **Browsing jobs:** Search by keyword, filter by Department, Location, or Employment Type, read branded company Hero/Story/Perks/FAQ sections, and click any job card to open the **Job Detail Modal** (`?job=:jobId`) with responsibilities, requirements, compensation, **Copy Link**, and **Apply Now**.

### 11.2 The 5-Step Apply Form & Email Verification Code

[SCREENSHOT: careers-apply-modal]

Clicking **Apply Now** opens a guided 5-step application flow (candidates can click **Save Draft** to resume on the same device before submitting):

1. **Step 1 — Verify Email:** Enter your email address and click **Send Verification Code**. Enter the **6-digit verification code** emailed to you to prove ownership and prevent spam submissions.
2. **Step 2 — Upload Resume (AI Pre-fill):** Upload a PDF/DOCX/TXT resume to let HireLogics pre-fill your contact info, summary, skills, work history, and education — or choose to fill details manually.
3. **Step 3 — Basic Details & Screening Questions:** Confirm Name, Phone, Location, Current/Expected Salary, Notice Period, and answer any job-specific screening questions.
4. **Step 4 — Work History, Skills & Education:** Review and refine parsed roles, dates, degrees, and skills.
5. **Step 5 — Review, Consent & Submit:** Accept the privacy/data consent checkbox and click **Submit Application**. Upon success, HireLogics displays and emails your personal **Application Tracking Link** (`/track/:token`).

### 11.3 Tracking Application Status

[SCREENSHOT: candidate-tracker]

- **How candidates reach it:** Open `/track/:token` from the confirmation screen or confirmation email.
- **What it shows:** Job title, company name, application submission date, current hiring stage, status timeline, and upcoming interview details if scheduled — without needing a candidate password.

---

## 12. Key End-to-End Flows

### 12.1 Create a Company and Its Admin
1. Sign in as **Super Admin** (`/login`).
2. Go to **Sidebar > Companies > Create Company** (`/companies/new`).
3. Enter **Company Name**, URL **Slug**, select a **Plan**, and fill the **Company Admin** name, email, and initial password (or invite).
4. Click **Create Company**.
5. Share `https://<app-domain>/<slug>/login` and credentials (or invite link) with the new Company Admin, or click **Open Workspace** in `/companies` to configure settings on their behalf.

### 12.2 Create and Publish a Job
1. Sign in as **Recruiter**, **HR Admin**, or **Company Admin**.
2. Go to **Sidebar > Jobs & Openings > Create Job Opening** (`/job-openings/new`).
3. Click **Import JD from File** (optional) to pre-fill from a PDF/DOCX, then complete Title, Department, Location, Experience, Skills, Description, Screening Questions, and Interview Rounds.
4. Click **Preview** to verify the candidate-facing card.
5. Click **Publish** (or **Submit for Approval**, then have a **Hiring Manager** or **HR Admin** approve and publish).
6. Verify the role appears live on `/careers/:company` (or `/jobs` for the default company).

### 12.3 Candidate Applies
1. Candidate opens `/careers/:company` (or `/jobs?job=:jobId`) and clicks **Apply Now**.
2. Candidate enters email, clicks **Send Verification Code**, and enters the 6-digit email OTP.
3. Candidate uploads their resume for AI pre-fill, completes Screening Questions, reviews Experience/Skills/Education, checks Consent, and clicks **Submit Application**.
4. Candidate bookmarks their `/track/:token` status link.
5. Staff immediately see the new applicant in **Applications** (`/applications`), **All Candidates** (`/database`), and the first stage of **Recruitment Pipeline** (`/pipeline`).

### 12.4 Screen and Move Through Pipeline Stages
1. Open **JD Match** (`/jd-match`), select the Job Opening, and review ranked AI fit percentages and skill gaps.
2. Open **Candidate 360** (`/candidates/:id`) to read the full resume, parsed breakdown, and screening answers.
3. Open **Recruitment Pipeline** (`/pipeline`), filter by the Job Opening, and drag candidate cards across stages (for example, `Applied` -> `Screening` -> `Shortlisted` -> `Interview`).
4. When moving to `Rejected`, `On Hold`, or `Offer`, complete the **Stage Transition Modal** (reason code or offer details) and click **Confirm Move**.

### 12.5 Schedule an Interview
1. From **Interviews** (`/interviews`), **Interview Calendar** (`/interviews/calendar`), or **Candidate 360** (`/candidates/:id`), click **+ Schedule Interview**.
2. Choose Candidate, Job title, Interview type, and Round number.
3. Select **Date**, **Time**, and **Duration** — confirm the live check says *"The panel is free..."*.
4. Choose a saved **Panel** (on Calendar) or add **Interviewers** (and optional **Client evaluators**).
5. Enter **Meeting link or place** and **Notes for the panel**, then click **Schedule**.
6. Send the calendar notification via **Send email** if not sent automatically (or use **Reschedule and notify** if timing changes).

### 12.6 Interviewer Submits Evaluation
1. Sign in as the assigned **Interviewer** (or **Hiring Manager** / **HR Admin**) and open **Interviews** (`/interviews`) > **Needs Feedback** tab (or **Evaluation & Scores** `/interviews/evaluations`).
2. Click **Give feedback** on the interview row.
3. Under **Panel Feedback**, score overall rating (1–5), document strengths/weaknesses, and select a verdict (**Recommendation**).
4. Under **Skill Assessment**, rate skills and weighted categories (ensuring weights total `100%` or using **Auto-Balance & Save**).
5. Click **Save Feedback**; the scorecard immediately updates on **Candidate 360** and **Evaluation & Scores**.

### 12.7 Skill Matrix and Job Match %
1. Upload resumes (`/upload`) or collect applications so AI extracts structured skills and experience.
2. Open **Skill Intelligence** (`/skills`) to inspect the organization's Skill Matrix across roles and candidates, identify skill depth, and locate top specialists.
3. Open **JD Match** (`/jd-match`), choose any Job Opening (or paste a new JD), adjust weights, and click **Match Candidates** to calculate Job Match % scores for every candidate with matched vs. missing skill breakdowns.

### 12.8 Reports and Exports
1. Open **Reports & Analytics** (`/analytics`) for company KPIs, Hiring Funnel, Sources & Channels, Time-to-Hire, and Recruiter Performance; or open **Pipeline Analytics** (`/pipeline?tab=analytics`) for stage conversion rates.
2. Apply Date Range, Department, or Job filters.
3. Click **Export CSV** on Analytics (`HR Admin+` / `reports:export`), **All Candidates** (`Recruiter+` / `candidates:export`), **Recruitment Pipeline**, or **Audit Log** (`HR Admin+` / `audit_logs:export`) to download spreadsheets.

### 12.9 Notifications
1. **In-App Bell Notifications:** Click the bell icon in the **TopHeader** to view new application, stage change, interview, and feedback alerts.
2. **Interview Invite & Reschedule Emails:** Triggered from **Schedule / Reschedule** or **Send email** using templates in **Settings > Email Templates** and your **Email Setup** SMTP server.
3. **Automatic Interview Reminders:** When `INTERVIEW_REMINDERS_ENABLED=True` on the backend, a background loop dispatches automated reminders **24 hours** and **1 hour** before upcoming scheduled interviews.
4. **Candidate Self-Service Status:** Candidates check real-time stage and interview progress at `/track/:token`.

---

## 13. Administration

### 13.1 Plans and Limits
- Configured globally by **Super Admin** under **Plans & Billing** (`/platform/plans`) and optionally overridden per tenant in **All Companies** (`/companies`).
- Enforces maximum active users, open jobs, stored candidates, monthly AI resume parses, and feature access (custom domains, API keys, careers builder).

### 13.2 Email (SMTP) Settings & Templates
- Configured per company under **Settings > Email Setup** (`/settings?tab=config`) and **Email Templates** (`/settings?tab=templates`).
- Passwords/secrets are stored encrypted at rest using `ENCRYPTION_KEY`. Always run **Send Test Email** after saving SMTP changes before sending candidate OTPs or interview invites.

### 13.3 Careers Page Branding, Domains & Embeds
- **Visual Branding:** Set logos, favicon, and primary/accent colors in **Settings > Branding** (`/settings?tab=branding`); those styles automatically style the login page (`/:company/login`), hosted careers site (`/careers/:company`), and embedded careers widget.
- **Builder & Custom Domain:** Customize page sections in **Career Page Builder** (`/career-page`) and bind a custom domain (`CNAME` + `TXT` verification) or copy website embed snippets in **Add to Your Website** (`/career-page/integrate`).

### 13.4 Integrations & API Keys
- Managed in **Settings > Integrations** (`/settings?tab=integration`).
- Issue scoped API keys (raw secret shown once on creation), rotate/revoke keys at any time, and configure webhook endpoints with signing secrets to push hiring events to external HRIS/payroll tools.

### 13.5 Audit Logs & Platform Settings
- **Audit Logs (`/audit-log`):** Immutable, searchable record of tenant changes (`company`, `user`, `role`, `invitation`, `master`, plus workspace switches) with before/after diffs and CSV export.
- **Platform Settings:** Managed by **Super Admin** (`/settings?tab=branding` in Platform mode and `/settings?tab=ai_config`) for platform branding, global MFA enforcement (`require_mfa_superadmin`, `require_mfa_all_staff`), data retention policies, and global AI parser configuration.

---

## 14. Troubleshooting / FAQ

- **I forgot my password and don't see a Reset Password link on `/login`.**
  Self-service email password reset is not enabled on `/login`. Ask your **Company Admin** or **HR Admin** to reset your password in **Company Users > User Accounts & Roles > Edit**, or ask a **Super Admin** to reset a Company Admin via `/companies`.
- **Sign-in says "Too many attempts. Please wait..."**
  Rate limiting allows `10` login attempts per email and `50` per IP every `15` minutes. Wait until the timer expires before retrying.
- **Why can't a Hiring Manager or Viewer see "Jobs & Openings" in the left sidebar?**
  The **Jobs & Openings** sidebar item checks the `upload` page permission (`candidates:create`). Hiring Managers and Viewers can still open `/job-openings` directly via notification links, bookmarks, or Search (`Ctrl+K` / `⌘ K`).
- **Verification codes or interview invite emails are not arriving.**
  Open **Settings > Email Setup** (`/settings?tab=config`) and click **Send Test Email**. Verify SMTP Host, Port, TLS/SSL mode, App Password, and Sender Email. Also check whether the candidate hit the public rate limit (`20` verification emails per IP per hour).
- **Careers page shows "This careers page was not found" or embedded widget is blank.**
  Confirm the company slug in `data-company="<slug>"`, make sure the company and its Careers Page status are turned **ON** (checked in **Career Page Builder** or **Job Openings** Company Bar), and check your website's `Content-Security-Policy` allows the script and API origins shown on `/career-page/integrate`.
- **Feedback Modal warns "Weightage Not 100% Balanced".**
  Evaluation categories for that Interview Type do not total `100%`. Click **Auto-Balance & Save** to normalize weights automatically, **Go Back to Edit**, or **Save Anyway**.
- **Resume upload stays stuck or fails.**
  Confirm the file is a genuine PDF, DOCX, DOC, or TXT (renamed extensions fail magic-byte validation), verify the `ai-backend` parser service is running (`AI_PARSER_URL`), and confirm the company has not exceeded its plan's monthly AI parse quota.
- **Why are "Candidate Registration", "Calendar sync", or "Online payments" disabled / marked "coming later"?**
  Those placeholders are intentionally disabled in the UI (`CompanySettings` and `Plans`). Candidates verify applications with 6-digit email OTP codes and track progress via `/track/:token`.

---

## 15. Appendix for IT

### 15.1 Backend Environment Variables (`server-backend/app/core/config.py` & Hardening)

| Variable | Default in `config.py` | Meaning & Safe Production Guidance |
| --- | --- | --- |
| `APP_NAME` | `"AI Resume Parser Backend"` | Service display name for FastAPI/OpenAPI metadata. |
| `APP_ENV` | `"development"` | Runtime environment (`development`, `staging`, `production`). |
| `DEBUG` | `True` | Enables debug mode (`false`/`0`/`no`/`prod`/`release` sets `False`). Always set `False` in staging/production. |
| `HOST` | `"0.0.0.0"` | Bind host for Uvicorn. |
| `PORT` | `8000` | Listen port (CI/PM2 production script binds port `8012`). |
| `DATABASE_URL` | `"mongodb://localhost:27017"` | MongoDB connection URI (point to secured replica set / Atlas in staging/prod). |
| `DATABASE_NAME` | `"ai_resume_parser_db"` | Target MongoDB database name. |
| `INTERVIEW_REMINDERS_ENABLED` | `True` | Starts background task sending 24h & 1h interview reminder emails. |
| `SECRET_KEY` | `"super-secret-key-change-in-production-ai-resume-parser-2026"` | JWT signing secret. **Startup refuses to boot** if this default is kept against any non-local MongoDB (`docs/phase12-hardening.md`). Generate with `openssl rand -hex 32`. |
| `ALGORITHM` | `"HS256"` | JWT signing algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `720` | Access token lifetime in minutes (12 hours default). |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `14` | Refresh token lifetime in days. |
| `DEFAULT_ADMIN_NAME` | `"Administrator"` | Seeded bootstrap admin name if no admin exists. |
| `DEFAULT_ADMIN_EMAIL` | `"admin@example.com"` | Seeded bootstrap admin email (change immediately in production). |
| `DEFAULT_ADMIN_PASSWORD` | `"Admin@123"` | Seeded bootstrap admin password (override before first boot in staging/prod). |
| `DEFAULT_ADMIN_ROLE` | `"admin"` | Role assigned to bootstrap admin (`admin` or `superadmin`). |
| `PERMISSIONS_MODE` | `"warn"` | RBAC enforcement mode (`warn` logs denials; set **`enforce`** in staging/production). |
| `RATE_LIMITS_ENABLED` | `True` | Enables MongoDB-backed fixed-window rate limiting on login & public apply routes. |
| `UPLOAD_FOLDER` | `"uploads"` | Local temp/storage directory for uploaded resumes and attachments. |
| `OPENAI_API_KEY` | `"sk-placeholder-api-key"` | Fallback OpenAI key (prefer setting valid key in secrets / encrypted AI config). |
| `AI_PARSER_URL` | `"http://localhost:8001/api/upload"` | Endpoint for the `ai-parser` microservice (`ai-backend`). |
| `AI_PARSER_POLL_TIMEOUT_SECONDS` | `900` | Max seconds polling an active parse job (15 min). |
| `AI_PARSER_QUEUE_TIMEOUT_SECONDS` | `3600` | Max seconds waiting for an AI parse queue item (60 min). |
| `AWS_ACCESS_KEY_ID` | `""` | AWS IAM key for S3 resume/asset storage (keep empty only for local dev). |
| `AWS_SECRET_ACCESS_KEY` | `""` | AWS IAM secret for S3 storage. |
| `AWS_REGION` | `"ap-south-1"` | AWS region for S3 bucket. |
| `AWS_BUCKET_NAME` | `"farm2bagv4live"` | S3 bucket name (override per environment so dev/staging/prod never share buckets). |
| `S3_UR` | `"https://farm2bagv4live.s3.ap-south-1.amazonaws.com/"` | Base S3 object URL prefix. |
| `S3_OBJECT_ACL` | `"private"` | S3 ACL for uploaded objects (`private` recommended; access served via expiring presigned links). |
| `FILE_LINK_TTL_MINUTES` | `60` | Validity window in minutes for generated file download links. |
| `PUBLIC_API_BASE_URL` | `""` | Public HTTPS origin of this backend used when generating careers embed snippets (`IntegrationGuide`). |
| `CAREERS_DOMAIN` | `""` | Wildcard/base domain for hosted company careers subdomains. |
| `CAREERS_EMBED_FILE` | `"<repo>/dist-careers/shinelogics-careers.js"` | Built standalone careers widget bundle served to external company sites. |
| `ENCRYPTION_KEY` | *(required in hardening)* | Fernet key (`docs/phase12-hardening.md`) used to encrypt company SMTP passwords, AI keys, and integration secrets at rest in MongoDB. |

**Frontend build-time variables observed in workflows & code:**
- `VITE_API_BASE_URL` (`.github/workflows/frontend.yml`): Backend API origin baked into the Vite React build.
- `VITE_CAREERS_SITE_URL` (`src/components/jobs/CompanyBar.tsx`): Optional separate public careers site origin if hosted apart from the staff app.

### 15.2 Deployment Architecture & CI/CD Workflows

This repository contains **3 deployment workflows** plus **1 test workflow** under `.github/workflows/`:

1. **Frontend (`.github/workflows/frontend.yml`)**:
   - Trigger: `push` to `development` *(update branch filter if promoting a `staging` branch)*.
   - Steps: `npm ci`, builds Vite bundle with `VITE_API_BASE_URL`, copies `dist/*` via SSH/SCP to `/var/www/resumeparser`, reloads **Nginx**.
2. **Backend API (`.github/workflows/backend.yml`)**:
   - Trigger: `push` to `development` (shares concurrency group `resumeparser-server-deploy` with AI Agents).
   - Steps: SSH to VPS (`~/ai_resume/Ai_resumeparser`), `git pull origin development`, prepares `server-backend/venv`, installs `requirements.txt`, starts/restarts **PM2** process **`python-app`** (Uvicorn FastAPI server on port `8012`), saves PM2 state, reloads **Nginx**.
3. **AI Parser Agent (`.github/workflows/ai-agent.yml`)**:
   - Trigger: `push` to `development` (same `resumeparser-server-deploy` concurrency group).
   - Steps: Runs `python -m compileall .` in `ai-parser/`, SSH to VPS (`~/ai_resume/Ai_resumeparser/ai-parser`), pulls code, activates `venv`, installs `requirements.txt`, starts/restarts **PM2** process **`ai-backend`** (`main.py`), saves PM2 state.
4. **Backend Tests (`.github/workflows/backend-tests.yml`)**:
   - Runs `pytest` against a MongoDB service on pull requests / manual dispatch.

*(Note: `docs/phase12-hardening.md` references a 3-workflow staging deploy release checklist; in this repository checkout all three deploy workflows currently listen on the `development` branch.)*

### 15.3 Dev-to-Staging Migration Steps

> **Repository note:** A standalone `server-backend/scripts/migrate_dev_to_staging.py` file is **not present** in this repository checkout. Instead, the repository provides three targeted migration scripts in `server-backend/scripts/` alongside the staging rehearsal checklist in `docs/phase12-hardening.md`.

Perform staging initialization / promotion in this order:

1. **Back up the target database:** Take a `mongodump` snapshot of the target/staging database before making changes.
2. **Provision staging environment secrets (never reuse dev secrets):**
   - Generate fresh `SECRET_KEY` (`openssl rand -hex 32`) and `ENCRYPTION_KEY` (Fernet key).
   - Set `DEBUG=False`, `APP_ENV=staging`, `PERMISSIONS_MODE=enforce`, `RATE_LIMITS_ENABLED=True`.
   - Point `DATABASE_URL` / `DATABASE_NAME` and `AWS_BUCKET_NAME` to isolated staging resources.
3. **Bootstrap & migrate existing data with the provided scripts (`server-backend/scripts/`):**
   - `python -m scripts.migrate_tenancy` — Ensures all tenant-owned collections carry valid `company_id` scope (`docs/phase12-hardening.md` Step 2).
   - `python -m scripts.migrate_candidates` — Backfills candidate/application schema fields and deduplicated identifiers.
   - `python -m scripts.migrate_scorecards` — Normalizes historical interview scorecard/category fields (`--dry-run` first to verify counts).
4. **Verify startup & indexes:** Start `python-app` via PM2 (`uvicorn main:app --port 8012`) and confirm lifespan completes cleanly (`SECRET_KEY` check passes, `app/core/indexes.py` creates all 40 indexes, default skills/masters/company bootstrap succeed).
5. **Run release smoke tests:** Verify `/login`, MFA enrollment, `PERMISSIONS_MODE=enforce` denials on restricted roles, careers page OTP application (`Rate limit` + email send), resume AI parse via `ai-backend`, and audit log CSV export.
