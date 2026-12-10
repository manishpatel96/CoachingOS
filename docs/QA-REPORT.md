# CoachingOS browser QA report

**Run date:** 2026-12-10
**Assessment:** Incomplete audit; not a production go-live sign-off

## Summary

| Measure | Result |
|---|---:|
| Application page routes exercised | 22 / 22 |
| Total counted checks | 133 |
| Passed | 130 |
| Failed | 0 |
| Blocked | 3 |
| Backend integration tests | 26 / 26 passed |
| Route / viewport checks | 66 / 66 passed |
| Frontend production build | Passed |
| Production bundle demo-credential scan | No matches |

The route/viewport count is 22 desktop route checks plus 22 tablet and 22 mobile checks. No horizontal overflow was observed at 1440×900, 768×1024, or 390×844. The desktop route sweep settled on all 22 routes with no browser console errors, failed requests, or HTTP errors. The intentionally invalid login produced the expected 401 and UI rejection.

The three blocked checks are clicks on public navigation links configured with `target="_blank"`. The browser harness did not expose their new tabs; each destination was opened directly and rendered successfully.

The checks cover the following route templates: `/login`, `/activate-account`, `/apply/:tenantSlug`, `/app/:tenantSlug`, `/site/:tenantSlug`, `/platform`, `/dashboard`, `/faculty-dashboard`, `/chat`, `/reports`, `/academics`, `/admissions`, `/students`, `/fees`, `/attendance`, `/exams`, `/ai-tests`, `/take-test/:testId`, `/communication`, `/parent-portal`, `/student-portal`, and `/settings`.

## Test environment and safety

- Frontend: `http://127.0.0.1:5174`; QA API: `http://127.0.0.1:5001`.
- Browser and API tests used synthetic accounts and a separate QA schema, `coachingos_qa_20261210_6f3a90`. Existing listeners on ports 5173 and 5000 were left untouched.
- The Vite production build passed. The development login screen contains seeded quick-access test accounts, but the production bundle contained neither their password strings nor the quick-access UI labels.
- The fee UI test recorded a ₹1 cash-counter payment to the synthetic student created during the test. No gateway payment was submitted. Messaging providers were configured as sandbox providers; no real SMS or WhatsApp messages were sent.
- The API suite was rerun with the application's recognized Razorpay mock credentials. An earlier test attempt used an unrecognized placeholder and attempted an external Razorpay order-creation request; it failed without creating a charge. That configuration was not reused.
- **Database incident:** An initial migration ran against the `.env`-configured `coachingos_db` before the isolated QA schema was selected. No deletion of rows or tables was observed, but migrations can change schema or data. The environment's ownership/disposability is unconfirmed; this report does not claim the database was unaffected and no rollback was attempted. Do not run further migrations against it until its owner confirms it is disposable or reviews the changes.
- The QA schema and its synthetic test records remain available for inspection.

## Results by area

| Area | Checks | Passed | Failed | Blocked |
|---|---:|---:|---:|---:|
| Backend API integration suite | 26 | 26 | 0 | 0 |
| Desktop route smoke checks | 22 | 22 | 0 | 0 |
| Tablet route/responsive checks | 22 | 22 | 0 | 0 |
| Mobile route/responsive checks | 22 | 22 | 0 | 0 |
| Browser authentication, logout and role access | 17 | 17 | 0 | 0 |
| Navigation links | 17 | 14 | 0 | 3 |
| Public enquiry and direct admission forms | 2 | 2 | 0 | 0 |
| Student creation and edit through UI | 2 | 2 | 0 | 0 |
| Offline fee collection and receipt endpoint | 2 | 2 | 0 | 0 |
| Attendance register save | 1 | 1 | 0 | 0 |
| **Total** | **133** | **130** | **0** | **3** |

The invalid-credentials screenshot is an expected negative authentication result, not a product defect:

![Expected invalid-login rejection](./qa-screenshots/qa-invalid-login.png)

The repository already contained other `fail_*.png` files before this run. They are not represented as evidence from this audit. No screenshot of the pre-fix logout redirect was retained.

## Confirmed bugs fixed

1. **Logout could preserve the previous protected route when changing users.** After logout, the next role could be sent back to the prior chat or portal route. Logout now clears stale route state. Repeat browser checks confirmed that a teacher lands on `/faculty-dashboard` and a student on `/student-portal`, including after leaving chat.
2. **Fresh demo seed data lacked upcoming courses.** The public website consequently had no upcoming-course entries. Two upcoming demo courses were added to the seed. A clean temporary schema was migrated and seeded, confirmed to contain both courses, and removed; the public-course API integration test also passed against synthetic upcoming-course data.

See [BUG-REPORT.md](./BUG-REPORT.md) for details.

## Production readiness

**Not approved for production based on this audit.** The build and covered API/browser checks passed, but many requested user workflows and controls were not exercised end-to-end in the browser. The configured database migration incident also requires owner review. No conclusion about production data safety or complete workflow readiness should be inferred from the passing checks.
