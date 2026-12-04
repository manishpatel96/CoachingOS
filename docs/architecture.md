# CoachingOS Architecture

CoachingOS is a multi-tenant SaaS Coaching Institute Management & Parent Automation platform built as a **Modular Monolith**.

## System Layers
- **Frontend**: React 19 + Vite + Tailwind CSS v4 + shadcn/ui-inspired component library (`frontend/src/`)
- **Backend**: Node.js + Express.js Modular Monolith (`backend/src/`)
- **Database**: MySQL 8 (`coachingos_db`) with strict `tenant_id` row-level isolation

## Multi-Tenancy & Security
1. **Verified Tenant Context**: `tenantContext` middleware derives `req.tenantId` exclusively from the verified JWT / session (`req.user.tenantId`), rejecting forged client `tenant_id` values with `403 CROSS_TENANT_FORBIDDEN`.
2. **Dual Authentication**:
   - Web browsers receive `HttpOnly`, `SameSite` cookies (`coachingos_access`, `coachingos_refresh`) paired with double-submit CSRF protection (`coachingos_csrf` + `X-CSRF-Token`).
   - Mobile / Android clients receive `accessToken` + `refreshToken` for standard `Authorization: Bearer` headers.
3. **Refresh Token Rotation**: Tokens belong to a `family_id`, rotate on use, tolerate a 10-second concurrent-request grace window, and revoke the entire family upon stale replay.
4. **Dynamic RBAC**: 8 core roles (`super_admin`, `institute_owner`, `branch_admin`, `receptionist`, `teacher`, `accountant`, `student`, `parent`) backed by `roles`, `permissions`, `role_permissions`, and `user_roles`.
