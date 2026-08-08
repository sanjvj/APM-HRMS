# HRMS Architecture

## Stack
- **Frontend:** React + Vite + TypeScript + Tailwind + shadcn/ui
- **State:** TanStack React Query (server) + Zustand (client UI state only)
- **Backend:** Supabase (Postgres + Auth + RLS + Edge Functions)
- **Deployment:** Vercel

## Folder structure

```
src/
  api/                 # Data layer. ONLY place that touches supabase.from(...)
    client.ts
    employees.ts
    attendance.ts
    leave.ts
    payroll.ts
    roles.ts
    index.ts           # public surface: import { employeesApi } from "@/api"
  features/            # Feature modules (hooks + components scoped per domain)
    auth/
      useAuth.ts
      useRoles.ts
      permissions.ts   # frontend HINTS only, RLS is source of truth
      index.ts
    employees/
    attendance/
    leave/
    payroll/
    leaderboard/
    disciplinary/
    appraisal/
    bonus/
    referral/
    helpdesk/
    policies/
    esl/
  components/
    common/            # AsyncBoundary, ErrorBoundary, EmptyState, etc.
    ui/                # shadcn primitives (do not edit by hand)
  pages/               # Route-level components only; thin
  hooks/               # Cross-cutting hooks
  lib/
    errors.ts          # toAppError() — never expose raw errors
    format.ts          # IST date + paise→rupee formatters
    queryClient.ts
    utils.ts
  store/               # Zustand stores (UI/local only, never server data)
  types/
    domain.ts          # Aliases over generated supabase types
  integrations/
    supabase/          # generated client + types (do not edit)
  i18n/                # EN / TA / HI dictionaries
```

## Rules
1. **No component imports from `@/integrations/supabase/*` directly.** Always go through `@/api/*`.
2. **All `api/*` functions return typed data and throw `AppError`** via `toAppError`. UI never sees raw Postgres errors.
3. **Every fetching screen uses `<AsyncBoundary>`** — loading / empty / error are mandatory.
4. **Permissions:** RLS is the source of truth. Frontend `permissions.ts` is for hiding UI affordances only.
5. **Money:** stored as `BIGINT paise`, displayed via `paiseToRupees()`.
6. **Dates:** stored UTC in Postgres, displayed in `Asia/Kolkata` via `formatDateIST` / `formatDateTimeIST`.
7. **Server-side business logic:** approvals, payroll calc, ESL sync, biometric ingestion — implemented as Edge Functions or Postgres triggers, never in the client.
8. **Audit logs:** any privileged mutation should write to `audit_logs` from a SECURITY DEFINER function or edge function.

## Auth flow
- `useAuth()` exposes session/user. Order is critical: `onAuthStateChange` registered BEFORE `getSession()`.
- `useRoles()` fetches `user_roles` for the signed-in user (cached 5 min).
- New signups auto-receive the `EMPLOYEE` role via the `handle_new_user` trigger.
- Linking a login to an employee record: HR sets `employees.user_id = auth.users.id` after onboarding.

## Approvals
- Single level: `reporting_manager_id` on `employees`.
- `manages_employee(manager_uid, employee_id)` SECURITY DEFINER function powers manager-scope RLS.
- A trigger on `leave_requests` blocks invalid status transitions (rejected/cancelled/withdrawn → anything).

## RLS matrix (summary)
| Table | EMPLOYEE | MANAGER | VIEW_ONLY_EXEC | FULL_ADMIN | SUPER_ADMIN |
|---|---|---|---|---|---|
| employees | self | + team | read all | full | full |
| attendance_logs | self | + team | read all | full | full |
| leave_requests | self CRUD (pending) | + team approve | read all | full | full |
| payroll_records | self (PROCESSED/PAID) | — | read all | full | full |
| disciplinary_logs | self read | + team read | read all | full | full |
| user_roles | self read | self read | self read | self read | full |
| audit_logs | — | — | — | — | read |
