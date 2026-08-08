
-- =========================================================
-- HRMS FOUNDATION MIGRATION
-- Single org, multi-location, single-level approvals
-- =========================================================

-- ---------- ENUMS ----------
CREATE TYPE public.app_role AS ENUM (
  'SUPER_ADMIN','VIEW_ONLY_EXEC','FULL_ADMIN','MANAGER','EMPLOYEE'
);

CREATE TYPE public.employment_status AS ENUM (
  'ACTIVE','PROBATION','NOTICE','SUSPENDED','TERMINATED','EXITED'
);

CREATE TYPE public.attendance_source AS ENUM (
  'BIOMETRIC','ESL','MANUAL','MOBILE','WEB'
);

CREATE TYPE public.attendance_status AS ENUM (
  'PRESENT','ABSENT','HALF_DAY','LATE','ON_LEAVE','HOLIDAY','WEEK_OFF'
);

CREATE TYPE public.leave_type AS ENUM (
  'CASUAL','SICK','EARNED','UNPAID','MATERNITY','PATERNITY','COMP_OFF','OTHER'
);

CREATE TYPE public.request_status AS ENUM (
  'PENDING','APPROVED','REJECTED','CANCELLED','WITHDRAWN'
);

CREATE TYPE public.payroll_status AS ENUM (
  'DRAFT','PROCESSED','PAID','FAILED','ON_HOLD'
);

CREATE TYPE public.disciplinary_severity AS ENUM (
  'VERBAL','WRITTEN','FINAL_WARNING','SUSPENSION','TERMINATION'
);

CREATE TYPE public.ticket_status AS ENUM (
  'OPEN','IN_PROGRESS','ON_HOLD','RESOLVED','CLOSED'
);

CREATE TYPE public.ticket_category AS ENUM (
  'HR','IT','PAYROLL','FACILITIES','EXIT','OTHER'
);

-- ---------- AUDIT MIXIN HELPERS ----------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ---------- LOCATIONS ----------
CREATE TABLE public.locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT,
  city TEXT,
  state TEXT,
  country TEXT NOT NULL DEFAULT 'IN',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- ---------- BUSINESS FUNCTIONS (departments) ----------
CREATE TABLE public.business_functions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- ---------- EMPLOYEES ----------
CREATE TABLE public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL, -- nullable
  employee_code TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT,
  date_of_birth DATE,
  date_of_joining DATE NOT NULL,
  date_of_exit DATE,
  designation TEXT,
  location_id UUID REFERENCES public.locations(id),
  business_function_id UUID REFERENCES public.business_functions(id),
  reporting_manager_id UUID REFERENCES public.employees(id),
  status public.employment_status NOT NULL DEFAULT 'ACTIVE',
  ctc_paise BIGINT, -- Indian rupee in paise (integer)
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);
CREATE INDEX idx_employees_user_id ON public.employees(user_id);
CREATE INDEX idx_employees_manager ON public.employees(reporting_manager_id);
CREATE INDEX idx_employees_location ON public.employees(location_id);

-- ---------- USER ROLES (separate, RLS-safe) ----------
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  location_id UUID REFERENCES public.locations(id), -- optional scoping
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (user_id, role, location_id)
);
CREATE INDEX idx_user_roles_user ON public.user_roles(user_id);

-- ---------- SECURITY DEFINER HELPERS ----------
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(_user_id UUID, _roles public.app_role[])
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = ANY(_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.employees WHERE user_id = auth.uid() LIMIT 1;
$$;

-- Returns true if _manager_user manages _employee_id (single level)
CREATE OR REPLACE FUNCTION public.manages_employee(_manager_user UUID, _employee_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.employees e
    JOIN public.employees mgr ON mgr.id = e.reporting_manager_id
    WHERE e.id = _employee_id AND mgr.user_id = _manager_user
  );
$$;

-- ---------- SHIFTS ----------
CREATE TABLE public.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  break_minutes INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

CREATE TABLE public.employee_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL REFERENCES public.shifts(id),
  effective_from DATE NOT NULL,
  effective_to DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);
CREATE INDEX idx_emp_shifts_emp ON public.employee_shifts(employee_id);

-- ---------- ATTENDANCE LOGS ----------
CREATE TABLE public.attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  check_in TIMESTAMPTZ,
  check_out TIMESTAMPTZ,
  source public.attendance_source NOT NULL DEFAULT 'BIOMETRIC',
  status public.attendance_status NOT NULL DEFAULT 'PRESENT',
  device_id TEXT,
  raw_payload JSONB,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (employee_id, log_date)
);
CREATE INDEX idx_attendance_emp_date ON public.attendance_logs(employee_id, log_date);

-- ---------- LEAVE BALANCES & REQUESTS ----------
CREATE TABLE public.leave_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type public.leave_type NOT NULL,
  year INTEGER NOT NULL,
  allocated NUMERIC(6,2) NOT NULL DEFAULT 0,
  used NUMERIC(6,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (employee_id, leave_type, year)
);

CREATE TABLE public.leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type public.leave_type NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days NUMERIC(6,2) NOT NULL,
  reason TEXT,
  status public.request_status NOT NULL DEFAULT 'PENDING',
  approver_id UUID REFERENCES public.employees(id),
  approver_comment TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  CHECK (end_date >= start_date)
);
CREATE INDEX idx_leave_emp ON public.leave_requests(employee_id);
CREATE INDEX idx_leave_status ON public.leave_requests(status);

-- Prevent invalid status transitions on leave requests
CREATE OR REPLACE FUNCTION public.guard_leave_status_transition()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status <> NEW.status THEN
    IF OLD.status IN ('REJECTED','CANCELLED','WITHDRAWN') THEN
      RAISE EXCEPTION 'Cannot change status from % to %', OLD.status, NEW.status;
    END IF;
    IF OLD.status = 'APPROVED' AND NEW.status NOT IN ('CANCELLED') THEN
      RAISE EXCEPTION 'Approved leave can only be cancelled';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_leave_status_guard
BEFORE UPDATE ON public.leave_requests
FOR EACH ROW EXECUTE FUNCTION public.guard_leave_status_transition();

-- ---------- PAYROLL ----------
CREATE TABLE public.payroll_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  period_year INTEGER NOT NULL,
  period_month INTEGER NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  gross_paise BIGINT NOT NULL DEFAULT 0,
  deductions_paise BIGINT NOT NULL DEFAULT 0,
  net_paise BIGINT NOT NULL DEFAULT 0,
  components JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.payroll_status NOT NULL DEFAULT 'DRAFT',
  processed_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (employee_id, period_year, period_month)
);

-- ---------- DISCIPLINARY ----------
CREATE TABLE public.disciplinary_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  severity public.disciplinary_severity NOT NULL,
  incident_date DATE NOT NULL,
  description TEXT NOT NULL,
  action_taken TEXT,
  issued_by UUID REFERENCES public.employees(id),
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- ---------- LEADERBOARD ----------
CREATE TABLE public.leaderboard_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  period_year INTEGER NOT NULL,
  period_month INTEGER NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  score NUMERIC(8,2) NOT NULL DEFAULT 0,
  breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (employee_id, period_year, period_month)
);

-- ---------- APPRAISALS ----------
CREATE TABLE public.appraisals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  cycle TEXT NOT NULL, -- e.g. '2026-H1'
  reviewer_id UUID REFERENCES public.employees(id),
  rating NUMERIC(3,2),
  summary TEXT,
  goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  status public.request_status NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (employee_id, cycle)
);

-- ---------- BONUSES ----------
CREATE TABLE public.bonuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  amount_paise BIGINT NOT NULL,
  reason TEXT,
  awarded_on DATE NOT NULL DEFAULT CURRENT_DATE,
  status public.request_status NOT NULL DEFAULT 'PENDING',
  approver_id UUID REFERENCES public.employees(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- ---------- REFERRALS ----------
CREATE TABLE public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  candidate_name TEXT NOT NULL,
  candidate_email TEXT,
  candidate_phone TEXT,
  position TEXT,
  status public.request_status NOT NULL DEFAULT 'PENDING',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- ---------- HELPDESK TICKETS ----------
CREATE TABLE public.helpdesk_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  raised_by_employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  category public.ticket_category NOT NULL,
  subject TEXT NOT NULL,
  description TEXT,
  status public.ticket_status NOT NULL DEFAULT 'OPEN',
  assigned_to_employee_id UUID REFERENCES public.employees(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- ---------- AUDIT LOG ----------
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id UUID,
  before JSONB,
  after JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_entity ON public.audit_logs(entity, entity_id);

-- ---------- updated_at triggers on all tables ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'locations','business_functions','employees','shifts','employee_shifts',
    'attendance_logs','leave_balances','leave_requests','payroll_records',
    'disciplinary_logs','leaderboard_scores','appraisals','bonuses','referrals',
    'helpdesk_tickets'
  ]) LOOP
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON public.%s
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', t, t);
  END LOOP;
END$$;

-- ---------- AUTO-CREATE EMPLOYEE ROLE ON SIGNUP (safety net) ----------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'EMPLOYEE')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =========================================================
-- ENABLE RLS ON EVERY TABLE
-- =========================================================
ALTER TABLE public.locations            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_functions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_shifts      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balances       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_records      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disciplinary_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_scores   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appraisals           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bonuses              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.helpdesk_tickets     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs           ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- RLS POLICIES
-- Convention:
--  - SUPER_ADMIN, FULL_ADMIN: full access
--  - VIEW_ONLY_EXEC: read everything
--  - MANAGER: read team, approve/edit team-scoped
--  - EMPLOYEE: read/write own data only
-- =========================================================

-- LOCATIONS / BUSINESS_FUNCTIONS / SHIFTS: readable by all authenticated; writable by admins
CREATE POLICY "auth read locations" ON public.locations FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write locations" ON public.locations FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

CREATE POLICY "auth read bf" ON public.business_functions FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write bf" ON public.business_functions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

CREATE POLICY "auth read shifts" ON public.shifts FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write shifts" ON public.shifts FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- USER_ROLES: only super admins can manage; users can read own
CREATE POLICY "self read roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "super read all roles" ON public.user_roles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'));
CREATE POLICY "super manage roles" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

-- EMPLOYEES
CREATE POLICY "self read employee" ON public.employees FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "manager read team" ON public.employees FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), id));
CREATE POLICY "exec read all employees" ON public.employees FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin write employees" ON public.employees FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- EMPLOYEE_SHIFTS
CREATE POLICY "self read empshift" ON public.employee_shifts FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read empshift" ON public.employee_shifts FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "exec read empshift" ON public.employee_shifts FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin write empshift" ON public.employee_shifts FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- ATTENDANCE
CREATE POLICY "self read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "exec read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin write attendance" ON public.attendance_logs FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- LEAVE BALANCES (read self/team/exec; write admin only)
CREATE POLICY "self read lb" ON public.leave_balances FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read lb" ON public.leave_balances FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "exec read lb" ON public.leave_balances FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin write lb" ON public.leave_balances FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- LEAVE REQUESTS
CREATE POLICY "self read leave" ON public.leave_requests FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "self insert leave" ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "self update pending leave" ON public.leave_requests FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id() AND status = 'PENDING')
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "mgr read leave" ON public.leave_requests FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "mgr update leave" ON public.leave_requests FOR UPDATE TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id))
  WITH CHECK (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "exec read leave" ON public.leave_requests FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin all leave" ON public.leave_requests FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- PAYROLL: highly sensitive
CREATE POLICY "self read payroll" ON public.payroll_records FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() AND status IN ('PROCESSED','PAID'));
CREATE POLICY "exec read payroll" ON public.payroll_records FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin write payroll" ON public.payroll_records FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- DISCIPLINARY
CREATE POLICY "self read disc" ON public.disciplinary_logs FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read disc" ON public.disciplinary_logs FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "exec read disc" ON public.disciplinary_logs FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin write disc" ON public.disciplinary_logs FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- LEADERBOARD: read all authenticated; write admin
CREATE POLICY "auth read lboard" ON public.leaderboard_scores FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write lboard" ON public.leaderboard_scores FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- APPRAISALS
CREATE POLICY "self read appr" ON public.appraisals FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read appr" ON public.appraisals FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "mgr update appr" ON public.appraisals FOR UPDATE TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id))
  WITH CHECK (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "exec read appr" ON public.appraisals FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin all appr" ON public.appraisals FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- BONUSES
CREATE POLICY "self read bonus" ON public.bonuses FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read bonus" ON public.bonuses FOR SELECT TO authenticated
  USING (public.manages_employee(auth.uid(), employee_id));
CREATE POLICY "exec read bonus" ON public.bonuses FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin all bonus" ON public.bonuses FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- REFERRALS
CREATE POLICY "self read referral" ON public.referrals FOR SELECT TO authenticated
  USING (referrer_employee_id = public.current_employee_id());
CREATE POLICY "self insert referral" ON public.referrals FOR INSERT TO authenticated
  WITH CHECK (referrer_employee_id = public.current_employee_id());
CREATE POLICY "self update pending referral" ON public.referrals FOR UPDATE TO authenticated
  USING (referrer_employee_id = public.current_employee_id() AND status = 'PENDING')
  WITH CHECK (referrer_employee_id = public.current_employee_id());
CREATE POLICY "exec read referral" ON public.referrals FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin all referral" ON public.referrals FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- HELPDESK
CREATE POLICY "self read ticket" ON public.helpdesk_tickets FOR SELECT TO authenticated
  USING (raised_by_employee_id = public.current_employee_id());
CREATE POLICY "self insert ticket" ON public.helpdesk_tickets FOR INSERT TO authenticated
  WITH CHECK (raised_by_employee_id = public.current_employee_id());
CREATE POLICY "self update own ticket" ON public.helpdesk_tickets FOR UPDATE TO authenticated
  USING (raised_by_employee_id = public.current_employee_id() AND status IN ('OPEN','IN_PROGRESS'))
  WITH CHECK (raised_by_employee_id = public.current_employee_id());
CREATE POLICY "assignee read ticket" ON public.helpdesk_tickets FOR SELECT TO authenticated
  USING (assigned_to_employee_id = public.current_employee_id());
CREATE POLICY "assignee update ticket" ON public.helpdesk_tickets FOR UPDATE TO authenticated
  USING (assigned_to_employee_id = public.current_employee_id())
  WITH CHECK (assigned_to_employee_id = public.current_employee_id());
CREATE POLICY "exec read ticket" ON public.helpdesk_tickets FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));
CREATE POLICY "admin all ticket" ON public.helpdesk_tickets FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- AUDIT LOGS: only super admins read; inserts only via SECURITY DEFINER funcs/edge fns
CREATE POLICY "super read audit" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'));
