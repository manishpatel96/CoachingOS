# CoachingOS Database Schema

Database: `coachingos_db` (MySQL 8, `utf8mb4_unicode_ci`)

## Core Multi-Tenant & RBAC Tables
- `tenants`, `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `refresh_tokens`, `audit_logs`

## Institute & Academic Tables
- `branches`, `academic_sessions`, `courses`, `batches`, `timetable_slots`, `lesson_plans`, `assignments`, `leave_requests`, `library_resources`

## Admissions, Students & Parents
- `enquiries`, `parent_visits`, `students`, `parents`, `student_parents`, `student_history`

## Fees, Attendance & Examinations
- `fee_plans`, `student_fee_accounts`, `fee_installments`, `fee_payments`, `expenses`
- `attendance_records`
- `exams`, `exam_subjects`, `exam_marks`, `exam_results`

## Communication, Automation & Analytics
- `notices`, `communication_logs`, `notifications`, `automation_workflows`, `automation_logs`, `instagram_rules`, `instagram_comment_logs`, `report_exports`
