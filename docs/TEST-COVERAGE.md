# CoachingOS test coverage

## Counted checks

The QA report counts 133 checks: 130 passed, 0 failed, and 3 blocked. Repeated checks from the same route/viewport and automation attempts with incorrect selectors are excluded.

| Category | Total | Passed | Failed | Blocked | Notes |
|---|---:|---:|---:|---:|---|
| Backend API integration | 26 | 26 | 0 | 0 | Includes auth, RBAC, tenant isolation, portals, fee/PDF, attendance, exams, AI question generation, communications, reports and exports |
| Desktop route smoke | 22 | 22 | 0 | 0 | All page route templates exercised; role-protected routes used representative roles |
| Tablet route/responsive | 22 | 22 | 0 | 0 | 768×1024; no horizontal overflow |
| Mobile route/responsive | 22 | 22 | 0 | 0 | 390×844; no horizontal overflow |
| Browser auth/session/RBAC | 17 | 17 | 0 | 0 | Five role logins, nine allow/deny checks, two logout retests, one invalid-login rejection |
| Navigation links | 17 | 14 | 0 | 3 | Internal links clicked; three `target="_blank"` clicks blocked by harness; destinations opened directly |
| Public application forms | 2 | 2 | 0 | 0 | Synthetic enquiry-only submission and synthetic direct admission |
| Student UI create/edit | 2 | 2 | 0 | 0 | Created synthetic admission, then edited the student record |
| Fee collection and receipt | 2 | 2 | 0 | 0 | Offline ₹1 cash entry; receipt endpoint returned HTTP 200 `application/pdf` |
| Attendance UI | 1 | 1 | 0 | 0 | Saved the selected batch's daily register with no absent notifications |
| **Total** | **133** | **130** | **0** | **3** | |

## Route inventory

All 22 route templates were exercised. Dynamic routes were tested with one seeded tenant slug and one seeded test ID.

| Route | Coverage |
|---|---|
| `/login` | Rendered; invalid credentials rejected |
| `/activate-account` | Route smoke |
| `/apply/:tenantSlug` | Route smoke; enquiry-only and direct-admission forms submitted |
| `/app/:tenantSlug` | Route smoke |
| `/site/:tenantSlug` | Route smoke; upcoming course content available |
| `/platform` | Super Admin access; Institute Owner denied |
| `/dashboard` | Route smoke; Institute Owner access |
| `/faculty-dashboard` | Route smoke; Teacher landing verified after logout |
| `/chat` | Route smoke; Teacher access and role restrictions checked |
| `/reports` | Route smoke; API report/export tests |
| `/academics` | Route smoke |
| `/admissions` | Route smoke; API enquiry CRUD coverage |
| `/students` | Route smoke; synthetic student create/edit |
| `/fees` | Route smoke; offline payment and receipt endpoint |
| `/attendance` | Route smoke; daily register saved |
| `/exams` | Route smoke; API examination coverage |
| `/ai-tests` | Route smoke; API generator and online-test coverage |
| `/take-test/:testId` | Student access checked; API live-attempt boundaries tested |
| `/communication` | Route smoke; API notices/automation coverage |
| `/parent-portal` | Parent access checked; API portal coverage |
| `/student-portal` | Student landing verified after logout; API portal coverage |
| `/settings` | Route smoke; Parent denied |

## Workflow coverage and gaps

| Workflow | Status | What was exercised / remaining gap |
|---|---|---|
| Authentication, logout, session handling | **Partially covered** | Browser login for Super Admin, Institute Owner, Teacher, Student and Parent; invalid login; teacher/student logout landing regression. API suite additionally covered all eight roles, refresh rotation/reuse, expired JWT, revocation, password reset and CSRF. Browser session-expiry UX was not exhaustively tested. |
| Role-based access | **Partially covered** | Nine representative browser allow/deny checks plus API RBAC and tenant-isolation cases. Not every role was tested against every page/action. |
| Student CRUD | **Partially covered** | Browser direct admission created a synthetic student and the student UI edit flow succeeded. UI deletion was not tested. Backend tests cover enquiry/fee-plan/lesson-plan CRUD, not a claim of full browser student CRUD. |
| Teacher/staff CRUD | **Not fully tested** | Role access and staff-facing routes were tested; complete staff creation/edit/deactivation workflows in the browser were not. |
| Attendance and reports | **Partially covered** | Daily batch register saved in browser; API suite covered attendance alerts and reports. Full monthly attendance/report UI controls were not exhaustively operated. |
| Fee collection, records and receipts | **Partially covered** | Recorded a synthetic ₹1 cash-counter payment, verified the payment row and receipt endpoint response (`application/pdf`, HTTP 200). No real payment was made. The browser harness did not expose a download event, so the saved-file UX remains unverified. |
| Online/offline examinations | **Partially covered** | API tests covered online test engine, anti-cheat, answer-key boundaries, marksheets and PDFs. Both online and offline exam creation/marking flows were not fully exercised in the browser. |
| AI generation and fallback | **Partially covered** | API tests exercised question generation, jobs, presets, bulk save/edit and test creation/deletion. A live external AI provider and a forced provider-outage fallback were not independently tested. |
| Assignments and study materials | **Partially covered** | Portal payloads and faculty PDF notes upload/download were covered by API tests. Assignment creation, submission, grading and complete material workflows were not all tested in the browser. |
| Live chat and PDF | **Partially covered** | API integration covered Socket.IO messaging, PDF attachment sharing and scope boundaries. Chat route/access rendered in browser; a full manual browser chat conversation was not performed. |
| Parent and student dashboards | **Partially covered** | Both routes rendered and role boundaries were spot-checked; API portal tests passed. Every dashboard control was not individually exercised. |
| Notifications and communications | **Partially covered** | API tests covered one-click notices, role-appropriate links, targeting, deletion and automation CRUD. Live external delivery was not attempted; providers were sandboxed. |
| Reports, exports and downloads | **Partially covered** | API tests covered period-based reports and typed CSV/PDF exports with permissions. Browser download artifacts were not exhaustively checked. |
| Public website and registration | **Partially covered** | Website/app/admission routes rendered; public enquiry-only and direct admission were submitted using synthetic data. Full onboarding and invitation activation were not completed in browser. |
| Responsive layouts | **Covered for viewport smoke** | All 22 routes checked at desktop, tablet and mobile widths; no horizontal overflow. This is not a full visual or device/browser compatibility review. |
| Console, API and server errors | **Covered for route sweep** | Final 22-route browser sweep had no console errors, failed requests or HTTP errors. Invalid login produced its expected 401. The backend test includes an intentional SQL-error test that logs an error while passing. |

## Readiness conclusion

The route, responsive, build and backend checks passed, but this is not complete end-to-end coverage of every requested control or workflow. Production readiness remains **unapproved** until the remaining browser workflows are exercised and the `coachingos_db` migration incident is reviewed by its owner.
