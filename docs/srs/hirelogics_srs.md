Team , 
we want to build a multi-tenant Job Portal managed by a Super Admin.
Super Admin: Manage the entire platform and create/manage multiple companies (tenants).
Company Career Page: Each company should have its own career page with a unique URL that can be integrated into its official website.
Job Openings &amp; Applications: Companies can publish job openings on their career pages, and candidates can apply directly.
Resume Upload: Candidates should be able to upload their resumes while applying.
AI Resume Parsing: The portal should extract resume information automatically and create a structured candidate profile.
Candidate Profile Management: HR should be able to view, update, and add additional information to candidate profiles.
Candidate Management: Each company should have its own candidate list and recruitment pipeline.
Interview Management: Companies should be able to schedule interviews and manage interview panels.
Interview Evaluation: Panel members should evaluate candidates, provide scores, feedback and ratings.
Skill Classification: Based on interview evaluations and ratings, candidates should be classified into Primary Skills and Secondary Skills.
Each company should have its own isolated database and recruitment environment, ensuring that candidate data, job openings, interviews, evaluations, reports and users remain completely separate from other companies.
Super Admin Module
The Super Admin will have complete control over the platform.
3.1 Super Admin Dashboard
The dashboard should display:
Total registered companies.
Active companies.
Inactive companies.
Total job openings.
Total candidates.
Total applications.
Total interviews.
Recruitment activity overview.
Recently registered companies.
Platform usage statistics.
3.2 Company Management
Super Admin should be able to:
Create new companies.
Edit company details.
Activate or deactivate companies.
Delete or archive companies.
Create company admin accounts.
Assign multiple administrators to a company.
Configure company-specific settings.
View company recruitment activity.
Access company-level dashboards (with appropriate audit controls).
Manage company subscription or plan, if applicable.
3.3 Company Registration Fields
Field
Description
Company Name
Registered or display name
Company Logo
Logo upload
Company Website
Official website
Industry
Industry classification
Company Description
About the company
Address
Company address
Contact Person
Company representative
Contact Email
Official email
Phone Number
Contact number
Company Status
Active / Inactive
Company Slug
Unique portal identifier
Career Page URL
Company's public recruitment page
[MOCKUP: docs/srs/mockups/image1.png]
Screen 1 – Super Admin Dashboard
Detailed UI Mockup – Completed
This dashboard is designed as the central control panel for the entire Job Portal.
Screen components
Section
Function
Left Navigation
Dashboard, Companies, Users, Settings, Reports, Audit Logs, Master Data
Top Navigation
Global search, notifications, profile
KPI Cards
Total Companies, Active Companies, Jobs, Candidates, Interviews, Hires
Recruitment Activity
Applications, Interviews, Hires trend chart
Recruitment Funnel
Applied → Screened → Shortlisted → Interviewed → Selected
Recent Companies
Newly created companies and company status
Company Activity
Platform-wide recruitment activity
Quick Actions
Create Company, Create Admin, Settings, Reports
Recent Activity
Platform event timeline
Dashboard KPI metrics
Total Companies
Active Companies
Active Jobs
Total Candidates
Interviews
Hires / Selected
Super Admin
├── Dashboard
├── Companies
│   ├── All Companies
│   ├── Create Company
│   └── Plans &amp; Billing
├── Users
├── Platform Settings
├── Reports &amp; Analytics
├── Audit Logs
└── Master Data
    ├── Skills
    ├── Job Categories
    ├── Industries
    └── Locations
Screen 2 – Companies List &amp; Management, including search, filters, company status, actions and company details.
[MOCKUP: docs/srs/mockups/image2.png]
Screen 2 – Companies List &amp; Management
Detailed UI Mockup – Super Admin
Purpose: Centralized management of all companies registered on the platform.
1. Top-Level Summary Cards
48 – Total Companies
42 – Active
6 – Inactive
1,256 – Total Jobs
26,340 – Total Candidates
4,892 – Total Interviews
2. Company Listing Table
Column
Description
Company
Logo &amp; company name
Industry
Industry classification
Jobs
Total jobs
Candidates
Total candidates
Interviews
Interview count
Plan
Subscription plan
Status
Active / Inactive
Created On
Registration date
Actions
Edit / View / More
3. Search &amp; Filters
Search by company name.
Search by industry.
Search by email.
Filter by industry.
Filter by status.
Filter by subscription plan.
Sort by creation date.
4. Company Actions
Action
Function
View
View complete company details
Edit
Edit company information
Activate / Deactivate
Change company status
Manage Users
Manage company admins/users
View Portal
Access company portal preview
Archive
Archive company
5. Company Details – Side Panel
When the Super Admin clicks a company, a side panel should open.
Company Overview
Company logo.
Company name.
Industry.
Company website.
Career page URL.
Contact person.
Email.
Phone.
Address.
Subscription plan.
Status.
Created date.
Recruitment Summary
Jobs.
Candidates.
Interviews.
Hires.
Actions
View Portal.
Edit Company.
Manage Users.
Companies
├── All Companies
├── Create Company
└── Plans &amp; Billing
Screen 3 – Create Company
[MOCKUP: docs/srs/mockups/image3.png]
Detailed UI Mockup – Company Setup Wizard
Purpose: Allow Super Admin to create a new company and configure its recruitment portal, company admin access and career page.
The screen is designed as a 4-step wizard with a live career-page preview on the right.
Step 1 – Company Details
Company Name
Company Slug
Industry
Company Website
Company Description
Contact Person
Official Email
Phone Number
Address
Country
State
City
Pincode
Step 2 – Admin &amp; Access
Admin Name
Admin Email
Admin Phone
Username
Role
Password / Invite
Access Permissions
Step 3 – Branding &amp; Career Page
Company Logo
Career Banner
Brand Colors
Company Culture
Benefits
Career Page Content
Career Page URL
Step 4 – Plan &amp; Review
Subscription Plan
User Limit
Job Posting Limit
Storage Limit
Portal Configuration
Review Company Information
Confirm &amp; Create
UI Design Principle
Live Preview: While configuring the company, Super Admin should be able to preview how the company's public career page will look.
The generated career URL should be unique and automatically validated.
_____________________________ Next company _____________________________
Screen 4 – Company Admin Dashboard
[MOCKUP: docs/srs/mockups/image4.png]
Detailed UI Mockup – Recruitment Operations
Purpose: The company's central dashboard for managing jobs, candidates, interviews and hiring performance.
1. Dashboard KPI Cards
Active Jobs – Currently published openings.
Total Candidates – Candidates in company database.
New Applications – Recent applications.
Interviews – Scheduled interviews.
Hires – Selected candidates.
Avg. Time to Hire – Recruitment efficiency.
2. Hiring Funnel
The dashboard shows the candidate progression:
Applications
2,340
Screened
1,620
Shortlisted
520
Interviewed
320
Selected
48
3. Recruitment Trend
A graph showing:
Applications.
Interviews.
Hires.
Filterable by:
Last 7 Days.
Last 30 Days.
Last 90 Days.
Custom Date Range.
4. Recent Job Openings
Job Title
Applicants
Status
Senior Java Developer
245
Active
Data Engineer (Databricks)
128
Active
UI/UX Designer
76
Active
QA Automation Engineer
64
Active
DevOps Engineer
52
Active
5. Upcoming Interviews
Dashboard should show:
Interview date.
Interview time.
Candidate.
Job title.
Interview panel.
Interview round.
6. Recent Candidates
Quick overview of:
Candidate name.
Skill.
Experience.
Rating.
Current recruitment status.
Company Portal
├── Dashboard
├── Jobs &amp; Openings
├── Candidates
├── Interviews
│   ├── Interview Calendar
│   ├── Interview Panels
│   └── Evaluation &amp; Scores
├── Recruitment Pipeline
├── Career Page
├── Company Users
├── Reports &amp; Analytics
└── Settings
[MOCKUP: docs/srs/mockups/image5.png]
Screen 5 – Job Openings Management
Detailed UI Mockup – Job Listing &amp; Management
Purpose: Company HR and Admin can manage all job openings from one centralized screen.
1. Job KPI Cards
Total Jobs
Active Jobs
Draft Jobs
Closed Jobs
Total Applications
Average Time to Hire
2. Search &amp; Filter
Search by Job Title.
Search by Job Code.
Department.
Location.
Job Status.
Experience.
Reset filters.
3. Job Listing Table
Column
Description
Job ID
Unique job code
Job Title
Position name
Department
Department
Location
Work location
Experience
Required experience
Applicants
Application count
Status
Active / Draft / Closed
Closing Date
Deadline
Actions
View / Edit / More
4. Job Actions
View Job.
Edit Job.
Duplicate Job.
Close Job.
Reopen Job.
Archive Job.
View Applications.
5. Job Details Side Panel
When clicking a job, the right-side panel should display:
Job Title.
Job ID.
Department.
Location.
Experience.
Vacancies.
Closing Date.
Hiring Progress.
Job Description.
Responsibilities.
Required Skills.
Application Count.
Interview Count.
Selected Candidates.
6. Hiring Progress
Example:
[MOCKUP: docs/srs/mockups/image6.png]
7. Navigation
Jobs &amp; Openings
├── All Job Openings
├── Create Job Opening
└── Job Templates
Screen 6 – Create / Edit Job Opening
[MOCKUP: docs/srs/mockups/image7.png]
Detailed UI Mockup – Job Creation Workflow
Purpose: Allow HR to create a job opening, define candidate requirements, configure interview rounds and publish the job on the company's career page.
1. Job Creation Wizard
The screen is divided into five steps:
Job Details
Requirements
Job Description
Hiring &amp; Workflow
Publish &amp; Settings
2. Job Details
Field
Description
Job Title
Position name
Job Code
Auto-generated
Department
Department
Employment Type
Full-time / Part-time / Contract
Work Mode
Onsite / Hybrid / Remote
Location
Job location
Vacancies
Number of positions
Experience
Min / Max experience
3. Required Skills
Primary Skills
The recruiter can add multiple primary skills.
Examples:
Java
Spring Boot
Microservices
REST API
Secondary Skills
Examples:
SQL
Docker
Kubernetes
AWS
4. Candidate Requirements
Qualification.
Experience.
Salary range.
Notice period.
Certifications.
Additional requirements.
5. Job Description
Fields:
Job Summary.
Key Responsibilities.
What We Offer.
Keywords / Tags.
6. Hiring Workflow
HR should be able to configure interview rounds for each job.
Round
Interview Type
Duration
1
HR Screening
30 min
2
Technical Round 1
60 min
3
Technical Round 2
60 min
4
Managerial Round
45 min
Features:
Add round.
Remove round.
Reorder rounds.
Set duration.
Define interview type.
7. Additional Settings
Publish on Career Page.
Accept Applications.
Show Salary Range.
Application Deadline.
Hiring Manager.
Application Notification Email.
Candidate Confirmation Email.
8. Live Job Preview
The right-side panel should show the live job preview.
The recruiter should be able to preview:
Company logo.
Job title.
Department.
Location.
Experience.
Employment type.
Job summary.
Responsibilities.
Skills.
Apply button.
9. Actions
Save as Draft.
Publish Job.
Screen 7 – Candidate Management List
Purpose: Provide HR and recruiters with a centralized, searchable candidate database for all job applications within their company.
[MOCKUP: docs/srs/mockups/image8.jpeg]
1. Candidate Dashboard Metrics
Total Candidates
New Candidates
Shortlisted
Interview Scheduled
Selected
Rejected
2. Candidate Listing Table
Column
Description
Candidate
Profile photo, name, candidate ID
Primary Skills
Core skills
Secondary Skills
Supporting skills
Experience
Total experience
Applied Job
Job opening
Applied Date
Application date
Rating
Candidate rating
Status
Recruitment status
Actions
View / Edit / Interview
3. Search &amp; Filter. – Use AI search 
Candidate name.
Email.
Skills.
Job title.
Experience.
Location.
Rating.
Application status.
Applied date.
Education.
4. Candidate Actions
Action
Function
View Profile
Open Candidate 360°
Edit
Update candidate details
Resume
View / Download resume
Schedule Interview
Schedule interview
Change Status
Update pipeline stage
Add Notes
Recruiter notes
Add Tags
Categorize candidates
5. Bulk Actions
Recruiters should be able to select multiple candidates.
Bulk status update.
Bulk interview scheduling.
Bulk tagging.
Export candidate list.
Send email notification.
6. Candidate Status
Applied.
Screening.
Shortlisted.
Interview Scheduled.
Interview Completed.
Selected.
Rejected.
On Hold.
7. Candidate List Navigation
Candidates
├── All Candidates
├── New Applications
├── Shortlisted
├── Interviewing
├── Selected
├── Rejected
└── Candidate Database
## Screen 8 – Candidate Profile 360° 
Candidate Profile 360°, including resume parsing data, education, experience, skill matrix, application history, interview scores and recruiter notes. 
[MOCKUP: docs/srs/mockups/image9.png]
This screen will bring the entire candidate history into a single view — resume-parsed data, skills, experience, applications, interview feedback, recruiter notes, and candidate activity.
[MOCKUP: docs/srs/mockups/image10.png]
## Screen 9 – Resume Parser &amp; AI Extraction Review
Next, we'll design the dedicated Resume Parsing &amp; Data Verification screen, where HR can review AI-extracted resume information, correct inaccurate fields, validate skills, and approve the candidate profile before moving into the recruitment pipeline.
[MOCKUP: docs/srs/mockups/image11.png]
This screen covers:
AI resume parsing and extraction confidence.
Editable candidate personal details.
Education and employment history.
Primary and secondary skills extraction.
AI insights and job FitScore.
Original resume preview.
Re-process resume.
Save &amp; Update Candidate Profile.
Next Screen – Screen 10: Interview Scheduling Calendar — calendar, interviewer availability, interview rounds, panel assignment, meeting links and candidate notifications.
Screen 10: Interview Scheduling Calendar — calendar, interviewer availability, interview rounds, panel assignment, meeting links and candidate notifications.
[MOCKUP: docs/srs/mockups/image12.png]
This screen includes:
Interview calendar – Day, Week &amp; Month views.
Total interviews, completed, rescheduled &amp; pending feedback KPIs.
Interview scheduling panel.
Candidate &amp; job selection.
Interview round selection.
Multiple interviewer/panel assignment.
Date, time &amp; duration.
Online, in-person &amp; telephone modes.
Meeting link.
Candidate and panel invitations.
Daily interview list with quick actions.
Screen 11: Interview Panel Management — create panels, assign interviewers, define roles, map expertise and manage interviewer availability.
[MOCKUP: docs/srs/mockups/image13.png]
This screen includes:
Panel creation and management.
Interviewer directory.
Technical expertise and skill mapping.
Panel lead designation.
Interviewer role assignment.
Panel availability settings.
Panel utilization and job assignment tracking.
Active/inactive panels.
Panel duplication and editing.
Interview Evaluation &amp; Scoring — structured interviewer evaluation, competency ratings, feedback, skill-wise scores and final hiring recommendations.
[MOCKUP: docs/srs/mockups/image14.png]
This screen includes:
Candidate and interview round details.
Structured competency evaluation.
Weighted scoring system.
1–5 rating per competency.
Technical skills, problem-solving, communication, ownership and cultural fit.
Automatic weighted score calculation.
Round-wise score tracking.
Interviewer comments.
Hiring recommendations:
Move to Next Round
Select for Hiring
Keep on Hold
Reject
Save Draft / Submit Evaluation.
Screen 13: Skill Matrix &amp; Primary/Secondary Skill Engine — automatically identify, rank, validate and classify candidate skills based on resumes, job requirements and interview scores.
[MOCKUP: docs/srs/mockups/image15.png]
## Skill Matrix &amp; Primary/Secondary Skill Engine
This screen includes:
Candidate-wise skill matrix.
Primary Skills (Core) vs Secondary Skills (Supporting).
AI skill extraction and classification.
Skill proficiency levels (1–5).
Candidate-to-job skill match percentage.
Job skill requirements.
Skill gap analysis.
Candidate skill heatmap.
Skill demand distribution.
Suggested additional skills.
Skill taxonomy management.
Exportable skill matrix.
Screen 14: Recruitment Pipeline Kanban — drag-and-drop hiring stages, candidate movement, pipeline conversion, stage-wise metrics and recruiter workflow.
[MOCKUP: docs/srs/mockups/image16.png]
This screen includes:
Visual drag-and-drop recruitment pipeline.
Applied → Screening → Shortlisted → Interviewing → Selected → Rejected.
Stage-wise candidate counts.
Candidate cards with skills, ratings and profile IDs.
Job-specific pipeline filtering.
Recruiter filtering.
Search and sorting.
Pipeline funnel analytics.
Stage conversion percentages.
Hiring progress vs vacancies.
Stage configuration.
Screen 15: Company Career Page Builder — customize company branding, logo, banner, colors, job listings, content blocks and public career-page URL.
[MOCKUP: docs/srs/mockups/image17.png]
This screen includes:
Drag-and-drop career page sections.
Hero banner and headline editor.
About Us and company culture sections.
Life at Company.
Open positions.
Employee testimonials and FAQs.
Section visibility controls.
Live desktop/mobile preview.
Multiple career-page templates.
Logo, favicon and banner customization.
Brand color customization.
SEO &amp; sharing settings.
Unique company career URL.
Publish / Update workflow.
Screen 16: Public Company Career Page — the actual candidate-facing website, displaying company branding, culture, job openings and search/filter options.
[MOCKUP: docs/srs/mockups/image18.png]
This is the actual public-facing career page candidates see when visiting the company's career URL.
Company branding, logo and navigation.
Hero banner and recruitment message.
Explore Open Positions CTA.
Company culture video.
Company value proposition.
Job search.
Department, location, experience and work-mode filters.
Job listing cards.
Skill tags per job.
Apply Now CTA.
Company culture and workplace gallery.
Employee testimonials.
Responsive website design.
Tenant-specific URL example: careers.shinelogics.com
Screen 17: Job Detail Page — candidate-facing job description, requirements, skills, salary/benefits, company information and Apply Now.
[MOCKUP: docs/srs/mockups/image19.png]
This screen includes:
Job title and banner.
Job ID, department, location, experience, work mode and posted date.
Job overview.
Key responsibilities.
Candidate requirements.
Required skills.
Good-to-have skills.
Salary/benefits and employee perks.
Prominent Apply Now CTA.
Social sharing.
Company profile and culture.
Back to Open Positions navigation.
Screen 18: Candidate Application Form — candidate registration, resume upload, AI-assisted application, personal details, skill extraction and submission confirmation.
[MOCKUP: docs/srs/mockups/image20.png]
This is the candidate-facing job application workflow.
5-step application wizard.
Personal details.
Resume upload (PDF, DOC, DOCX).
AI resume parsing.
Auto-filled candidate information.
Education details.
Work experience.
Skills &amp; additional information.
LinkedIn / GitHub / portfolio.
Expected salary and notice period.
Privacy policy and consent.
Save as draft.
Review &amp; submit application.
The form is designed to minimise manual data entry by using AI resume extraction to pre-fill the candidate's information.
Screen 19: Company User Management &amp; Role Permissions — company HR, recruiters, hiring managers, interviewers, access control and team management.
[MOCKUP: docs/srs/mockups/image21.png]
This screen includes:
Company user directory.
Invite user workflow.
User activation/deactivation.
Pending invitations.
Role distribution.
Departments &amp; teams.
Role management.
Custom role creation.
Permission matrix.
Module-level access control.
Interviewer and Hiring Manager permissions.
Audit logs.
Bulk user management.
### Default roles
Role
Access
Company Admin
Full tenant access
HR Admin
HR, recruitment &amp; user management
Recruiter
Jobs, candidates &amp; recruitment pipeline
Hiring Manager
Candidates, feedback &amp; hiring decisions
Interviewer
Interviews &amp; evaluations
HR User
Limited HR operational access
Viewer
Read-only access
Screen 20: Recruitment Reports &amp; Analytics Dashboard — recruitment funnel, hiring performance, recruiter productivity, time-to-hire, source analytics and job-wise metrics.
[MOCKUP: docs/srs/mockups/image22.png]
Recruitment KPI dashboard.
Jobs opened, applications, shortlisted, interviews and hires.
Time-to-hire tracking.
Recruitment funnel.
Stage conversion rates.
Monthly hiring trends.
Application source analytics.
Department-wise hiring performance.
Recruiter productivity and performance.
Interview analytics.
Job-wise reports.
Custom report builder.
AI-powered recruitment insights.
Export / Download reports.
Screen 21: Company Settings &amp; Tenant Configuration — company profile, branding, recruitment workflow, email templates, integrations, security, career page and tenant configuration.
[MOCKUP: docs/srs/mockups/image23.png]
This screen includes:
Company profile management.
Industry and company type.
Company size and description.
Contact and location details.
Logo and favicon upload.
Brand color configuration.
Recruitment workflow settings.
Candidate registration enable/disable.
AI resume parsing controls.
Duplicate candidate detection.
Data retention policy.
Multi-department hiring.
Job publishing approval.
Interview calendar integrations.
Timezone configuration.
Email templates.
Integrations.
Tenant-level preferences.
Screen 22: Super Admin – Platform Settings &amp; Global Configuration — manage the entire job portal platform, global masters, subscription plans, tenant policies, security, system integrations and platform-wide configuration
[MOCKUP: docs/srs/mockups/image24.png]
This screen includes:
Global platform configuration.
Tenant / Company management.
Subscription plans &amp; billing.
Global master data and taxonomy.
Skills and skill groups.
Job categories.
Industries.
Experience levels.
Education levels.
Locations.
Default recruitment workflow.
Email &amp; notification templates.
Platform integrations.
MFA and SSO policies.
Data retention policy.
Audit logs.
System health.
Background jobs.
Platform operational controls.
### Super Admin platform modules
Module
Purpose
Platform Dashboard
Platform-wide KPIs
Tenants / Companies
Tenant lifecycle management
Users (All Tenants)
Global user administration
Subscription &amp; Billing
Plans, billing &amp; payments
Plans &amp; Pricing
SaaS pricing management
Platform Settings
Global configuration
Masters &amp; Taxonomy
Skills, industries, categories, etc.
Recruitment Workflow
Default workflow configuration
Email &amp; Notifications
Templates and notification rules
Integrations
Global integration management
Security &amp; Compliance
Access, policies, security
Tenant Policies
Tenant restrictions and standards
Audit Logs
System-wide audit trail
System Health
Monitoring and operational health
--------------------------- end-------------------------------------
HireLogics – Multi-Tenant Recruitment &amp; Job Portal
Software Requirements Document (Developer Reference)
Version: 1.0 | Status: Initial Development Requirements
# 1. Project Overview
HireLogics is a multi-tenant recruitment platform that allows the platform administrator to create and manage multiple companies. Each company will have its own recruitment workspace, users, jobs, candidates, interview process, reports and branded career page. Candidates can apply for jobs through a company career page and upload resumes. The system will extract resume information and create a structured candidate profile.
# 2. Project Objectives
Build a centralized recruitment platform for multiple companies.
Allow Super Admin to create, configure and manage company tenants.
Provide each company with a separate recruitment workspace and branded career page.
Manage jobs, candidates, applications, interviews, evaluation and hiring.
Extract candidate information from uploaded resumes using AI-assisted parsing.
Track candidate skills and classify Primary and Secondary Skills.
Provide recruitment analytics and reporting.
Ensure tenant data isolation and role-based access.
# 3. User Roles
Role
Responsibilities
Super Admin
Manage platform, tenants, subscription plans, global settings, masters, platform users, security and platform reports.
Company Admin
Manage company settings, users, roles, jobs, candidates, recruitment workflows and reports.
HR Admin
Manage HR/recruitment operations, users where permitted, jobs, candidates and interviews.
Recruiter
Create/manage jobs, candidates, applications, pipeline, interviews and candidate communications.
Hiring Manager
Review assigned candidates, provide feedback and participate in hiring decisions.
Interviewer
View assigned interviews, evaluate candidates and submit interview feedback.
Viewer
Read-only access to permitted company data.
Candidate
View jobs, submit applications, upload resumes and receive application communications.
# 4. System Modules
## 4.1 Super Admin Dashboard
Display platform-level KPIs: tenants, users, jobs, applications, interviews and hires.
Display platform activity and usage summaries.
Provide quick access to tenant creation, users, plans, masters and reports.
## 4.2 Tenant / Company Management
Create, view, edit, activate, deactivate and archive companies.
Store company name, slug, industry, website, description, contact information and address.
Configure tenant status, plan, limits and branding.
Generate a unique career-page URL for each tenant.
Manage tenant users and tenant configuration.
Prevent access to tenant data when a tenant is disabled.
## 4.3 Company Dashboard
Display company KPIs: active jobs, applications, shortlisted candidates, interviews and hires.
Display recruitment funnel and hiring trends.
Show recent jobs, recent candidates and upcoming interviews.
Provide quick actions for creating jobs, reviewing applications and scheduling interviews.
## 4.4 Job Management
Create, edit, view, duplicate, publish, close and archive job openings.
Maintain job title, code, department, category, location, work mode, employment type, experience, salary, description, responsibilities and requirements.
Define Primary and Secondary skills required for the job.
Configure job-specific recruitment workflow where permitted.
Support draft, approval, published, closed and archived statuses.
Track applications received for each job.
## 4.5 Career Page Builder
Allow company users with permission to customize the public career page.
Configure logo, banner, brand colors, company introduction, culture, benefits, testimonials and content sections.
Configure page visibility and section order.
Provide desktop and mobile previews.
Configure career-page URL and SEO/sharing settings.
Publish and update the career page.
## 4.6 Public Career Page
Display company branding, introduction and open jobs.
Allow job search and filtering by location, department, experience and work mode where available.
Display job details and Apply Now action.
Provide a responsive mobile-friendly page.
Display only jobs that are approved and published.
## 4.7 Job Detail Page
Display job title, location, experience, work mode, employment type and posted date.
Display job description, responsibilities, qualifications and required skills.
Display salary and benefits when configured.
Provide Apply Now and job sharing actions.
Link back to the company career page and job listing.
## 4.8 Candidate Application
Allow candidates to apply for published jobs.
Collect candidate details, resume, education, work experience, skills, links and other configured questions.
Allow PDF, DOC and DOCX resume uploads subject to platform limits and security checks.
Parse resume content and pre-fill application information where possible.
Allow candidates to review and correct extracted data before submission.
Record consent and application submission.
Show submission confirmation.
## 4.9 Resume Parsing
Extract candidate contact details, education, employment history, skills, certifications and resume text.
Present extracted information for recruiter review and correction.
Display extraction confidence where available.
Allow reprocessing and manual editing.
Store the original resume securely.
Do not automatically reject candidates solely based on AI extraction or AI score.
## 4.10 Candidate Management &amp; Candidate 360
Maintain a candidate profile and candidate database.
Display contact details, education, employment history, skills, resume, links, notes and activity.
Display applications made by the candidate within the tenant.
Allow authorized users to edit candidate information.
Allow tagging, notes, recruiter assignment and status updates.
Detect possible duplicate profiles using normalized email and/or phone.
Require controlled review before merging duplicate profiles.
## 4.11 Application Management
Maintain a separate application record for each candidate-job relationship.
Track application status and recruitment stage.
Assign recruiter and manage source information.
Maintain application history and stage-change history.
Allow authorized users to move applications between workflow stages.
Record reasons and comments where configured.
## 4.12 Recruitment Pipeline
Display candidates in a Kanban-style pipeline.
Support configurable stages, such as Applied, Screening, Shortlisted, Interview, Selected, Offer, Hired, Rejected, On Hold and Withdrawn.
Allow authorized users to move candidates between stages.
Apply permissions and workflow rules to stage transitions.
Display stage counts, candidate cards and relevant candidate/job information.
Record stage changes in history.
## 4.13 Interview Scheduling
Schedule interviews against an application.
Select interview round, date, time, duration, interview mode and interviewers.
Support online, telephone and in-person interviews.
Store meeting links and location details.
Allow rescheduling and cancellation.
Send interview notifications and reminders.
Display interview calendar in day, week and month views.
## 4.14 Interview Panel Management
Create and manage interviewer panels.
Add panel members and assign panel roles.
Maintain interviewer expertise and availability where supported.
Assign panels to interview rounds or jobs.
Allow panel changes by authorized users.
## 4.15 Interview Evaluation &amp; Scoring
Provide structured evaluation forms for interviewers.
Configure evaluation criteria and weights.
Allow skill and competency ratings on a configurable scale.
Collect comments, strengths, concerns and recommendations.
Calculate weighted scores when configured.
Support recommendations such as Next Round, Select, Hold or Reject.
Allow draft and submitted evaluations.
Restrict evaluation access to authorized users.
## 4.16 Skill Intelligence
Maintain global and tenant-specific skill catalogs, subject to platform rules.
Extract skills from resumes and job descriptions.
Classify skills as Primary or Secondary.
Allow authorized users to edit and verify skill classifications.
Record skill proficiency, source, verification status and confidence.
Compare candidate skills against job requirements.
Display skill match and skill gap information.
Keep AI-generated skill or match scores advisory and explainable.
## 4.17 Company User Management &amp; Permissions
Invite, activate, deactivate and manage company users.
Assign roles and departments.
Support standard roles and custom roles.
Configure permissions by module and action.
Support access restrictions for assigned jobs, departments or candidates where required.
Maintain user activity and audit logs.
Allow bulk user actions where permitted.
## 4.18 Reports &amp; Analytics
Provide recruitment KPI dashboard.
Report on jobs, applications, shortlisted candidates, interviews, hires and time-to-hire.
Provide recruitment funnel and conversion metrics.
Report on application sources.
Report on recruiter performance.
Report on department and job performance.
Provide interview analytics.
Allow date, job, department and recruiter filters where applicable.
Allow report export.
## 4.19 Company Settings
Maintain company profile and contact details.
Configure branding and career page settings.
Configure recruitment workflow.
Configure email templates and notifications.
Configure integrations.
Configure security and access preferences.
Configure data retention and tenant preferences.
Configure timezone and company-specific settings.
## 4.20 Platform Settings &amp; Global Configuration
Maintain platform name, URL, support contact and default settings.
Manage global skill, job category, industry, location, education and experience masters.
Manage subscription plans, feature limits and tenant policies.
Configure default recruitment workflow.
Configure global email and notification templates.
Configure platform integrations and security settings.
Manage audit logs and system health information.
## 4.21 Notifications
Send application acknowledgement.
Notify recruiters about new applications.
Send interview invitations, reminders, reschedules and cancellations.
Notify interviewers about pending evaluations.
Send candidate status communications where configured.
Support email and in-app notifications initially.
Allow optional SMS or WhatsApp integrations as future enhancements.
## 4.22 Audit Logs
Record important user and system actions.
Capture actor, tenant, action, affected record, timestamp and relevant details.
Allow authorized users to search and filter logs.
Keep platform-level and tenant-level logs appropriately separated.
# 5. Business Rules
Each company must be treated as a separate tenant.
Every tenant-owned record must be associated with a tenant ID.
Users must only access data allowed by their tenant and permissions.
A candidate may have multiple applications within a tenant.
Candidate profiles and job applications must be separate records.
Only approved and published jobs are visible on public career pages.
Application stage changes must be recorded in history.
Interview evaluations must be associated with an interview and application.
AI-generated resume extraction, skill match and ranking must be advisory and reviewable.
Duplicate candidate records must be reviewed before merging.
Tenant-specific configuration must not alter another tenant’s data or settings.
Disabled tenants must not be able to access tenant application services, subject to authorized platform administration.
# 6. Data Isolation &amp; Security Requirements
Use a tenant-aware data model with tenant_id on tenant-owned records.
Derive tenant context from authenticated identity and validated tenant selection; do not trust tenant IDs supplied only by the client.
Validate tenant ownership for every tenant-scoped API and record access.
Use tenant-scoped queries and database controls such as Row-Level Security where practical.
Store resumes and documents in secure storage with tenant-scoped access controls.
Use signed or controlled file access; avoid public resume URLs.
Implement role-based access control.
Implement secure authentication, password handling and session/token controls.
Support MFA and enterprise SSO as configurable/phase-based features.
Record sensitive administrative and recruitment actions in audit logs.
Validate and securely process uploaded files.
Implement retention, deletion and privacy workflows according to applicable policies and laws.
# 7. Non-Functional Requirements
Area
Requirement
Performance
Common pages and API operations should be responsive under expected tenant and user load. Performance targets must be finalized during technical planning.
Scalability
Architecture should support adding tenants, users, jobs and applications without redesigning the core data model.
Availability
Production deployment should include monitoring, backups and recovery procedures.
Security
Implement authentication, authorization, tenant isolation, secure storage and auditability.
Usability
Admin and recruiter workflows should be simple, consistent and responsive.
Compatibility
Support current major desktop browsers and responsive mobile layouts.
Maintainability
Build modules with clear service boundaries, reusable components and documented APIs.
Monitoring
Monitor application errors, service health, background jobs and infrastructure.
Backup &amp; Recovery
Configure database and file backups with tested recovery procedures.
Privacy
Support controlled access, retention and deletion of candidate data.
# 8. Suggested Technology Stack
Component
Suggested Technology
Frontend
React / Next.js / TypeScript
UI Framework
Reusable component library and Tailwind CSS
Backend
Java + Spring Boot
API
REST APIs
Database
PostgreSQL
Caching
Redis, if required
File Storage
S3-compatible object storage
Resume Parsing / AI
Provider-independent AI and document processing service
Authentication
JWT/session-based authentication with refresh and revocation controls
Integration
OAuth2 / OIDC, webhooks and API integrations where required
Deployment
Docker and cloud infrastructure
Monitoring
Application logs, metrics, tracing and alerting
# 9. High-Level Database Entities
Entity / Table
Purpose
tenants
Company tenant master
tenant_settings
Tenant configuration
tenant_domains
Career-page and custom domains
platform_users
Platform administrator users
company_users
Company users
roles / permissions
Role and access configuration
departments / teams
Company organization structure
jobs
Job openings
job_skills
Required skills per job
candidates
Candidate profile
candidate_educations
Candidate education
candidate_experiences
Employment history
candidate_skills
Candidate skill records
candidate_documents
Resume and document metadata
applications
Candidate-job applications
application_status_history
Stage and status history
workflow_definitions / stages
Recruitment workflow configuration
interviews
Interview schedule
interview_panels / panel_members
Interview panel configuration
interview_evaluations / scores
Interview feedback and scores
career_page_content
Career-page content
notification_templates / logs
Notification configuration and delivery history
subscriptions / plans
Tenant plans and usage
audit_logs
Platform and tenant audit records
# 10. High-Level API Modules
API Area
Representative Endpoints
Authentication
/api/v1/auth/login, /logout, /refresh, /me
Admin / Tenants
/api/v1/admin/tenants, /admin/users, /admin/plans
Platform Masters
/api/v1/admin/masters/skills, /job-categories, /industries
Company Settings
/api/v1/company/settings, /company/users, /company/roles
Jobs
/api/v1/jobs, /jobs/{id}, /jobs/{id}/publish
Candidates
/api/v1/candidates, /candidates/{id}, /candidates/{id}/skills
Applications
/api/v1/applications, /applications/{id}/stage, /applications/{id}/history
Resume
/api/v1/resume/upload, /resume/parse, /resume/{id}/parsed-data
Interviews
/api/v1/interviews, /interview-panels, /evaluations
Skills
/api/v1/skills, /candidate-skills, /job-skills, /skill-match
Analytics
/api/v1/analytics/dashboard, /funnel, /source-analysis, /recruiter-performance
Career Page
Public career page endpoints and tenant career-page configuration APIs
Detailed API request/response contracts, error formats, pagination, validation and authorization requirements will be documented during implementation design.
# 11. Development Phases
Phase
Scope
Phase 1 – Foundation
Authentication, Super Admin, tenant creation, tenant isolation, company users, roles and masters.
Phase 2 – Jobs
Job CRUD, job skills, approvals, publishing and job templates.
Phase 3 – Career Page
Career page builder, public page, job detail and page configuration.
Phase 4 – Applications
Candidate application form, resume upload, parsing and application records.
Phase 5 – Candidate Management
Candidate 360, profile editing, candidate database, notes, tags and duplicate review.
Phase 6 – Pipeline
Recruitment stages, Kanban, recruiter assignment and status history.
Phase 7 – Interviews
Scheduling, calendar, panels, evaluations and scoring.
Phase 8 – Skills Intelligence
Skill extraction, Primary/Secondary classification, matching and skill gap.
Phase 9 – Analytics
Recruitment dashboard, funnel, source, recruiter, job and interview analytics.
Phase 10 – SaaS &amp; Operations
Subscription/usage, integrations, advanced security, monitoring and stabilization.
# 12. Initial Acceptance Criteria
Super Admin can create a tenant and configure company details.
Company Admin can log in to the tenant workspace.
Tenant users cannot access another tenant’s records through UI or API.
Company Admin can invite users and assign roles.
Authorized users can create, edit, publish and close jobs.
Published jobs appear on the tenant career page.
Candidates can submit applications and upload resumes.
Resume parsing creates editable structured candidate information.
Recruiters can view candidate profiles and manage applications.
Application stage changes are recorded and displayed in history.
Recruiters can schedule interviews and assign interviewers.
Interviewers can submit evaluations for assigned interviews.
Candidate skill records can be reviewed and classified.
Reports display tenant-scoped recruitment metrics.
Important administrative and recruitment actions are recorded in audit logs.
Platform settings and global masters are managed by authorized Super Admin users.
# 13. Recommended Initial Development Priority
Authentication and tenant isolation.
Super Admin tenant management.
Company users, roles and permissions.
Company settings and master data.
Job management.
Career page and public job pages.
Candidate application and resume upload.
Resume parsing and Candidate 360.
Application management and recruitment pipeline.
Interview scheduling, panels and evaluations.
Skill Intelligence.
Reports and analytics.
Subscription management, integrations and advanced platform features.
# 14. Developer Notes
Use UUIDs for primary identifiers unless the team approves another standard.
Use consistent API response and error formats.
Support pagination, sorting and filtering for list APIs.
Use configurable workflows rather than hardcoded stages.
Maintain separate Candidate and Application entities.
Use reusable frontend components and consistent screen layouts.
Keep AI processing asynchronous where processing time may be significant.
Use secure file storage and controlled resume access.
Implement automated tests for tenant isolation and role permissions.
Do not consider the UI mockups to be final business logic; implement the rules in this document and confirm unresolved details with the product owner.
# 15. Scope of This Document
This document defines the initial functional requirements and high-level technical expectations for HireLogics. Detailed ERD, full field-level schema, API contracts, screen-level validation, workflow transition rules, integration specifications, and test cases will be elaborated during the detailed design and implementation stages.