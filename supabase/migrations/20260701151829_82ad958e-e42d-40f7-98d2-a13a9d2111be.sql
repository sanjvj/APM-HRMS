
DO $$ BEGIN CREATE TYPE public.exit_type AS ENUM (
  'RESIGNATION','PROBATION_RESIGNATION','RETIREMENT','TERMINATION',
  'MISCONDUCT_TERMINATION','ABSCONDING','MUTUAL','CONTRACT_END','DEATH','MEDICAL'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.exit_status AS ENUM (
  'DRAFT','PENDING_MANAGER','PENDING_DEPT_HEAD','PENDING_HR','PENDING_PAYROLL',
  'PENDING_FINANCE','PENDING_FINAL','CLEARANCE','FNF_READY','FNF_APPROVED',
  'PAID','RELIEVED','REJECTED','WITHDRAWN'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.clearance_dept AS ENUM (
  'MANAGER','HR','IT','FINANCE','ADMIN','ASSET','DOCS','ADVANCE',
  'BOND','ATTENDANCE','LEAVE','WELFARE'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.clearance_status AS ENUM ('PENDING','CLEARED','BLOCKED','NA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.fnf_line_kind AS ENUM ('EARNING','RECOVERY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.asset_condition AS ENUM ('GOOD','DAMAGED','LOST','NOT_RETURNED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.fnf_status AS ENUM ('DRAFT','APPROVED','PAID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.exit_approval_decision AS ENUM ('APPROVED','REJECTED','RETURNED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.exit_letter_kind AS ENUM (
  'RESIGNATION_ACCEPT','RELIEVING','EXPERIENCE','FNF_STATEMENT','NO_DUES',
  'BOND_RELEASE','ASSET_CLEARANCE','EXIT_INTERVIEW'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.exit_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  exit_type public.exit_type NOT NULL,
  initiated_by_user_id uuid, initiated_by_role text,
  resignation_date date, requested_lwd date, actual_lwd date,
  reason text, remarks text,
  status public.exit_status NOT NULL DEFAULT 'DRAFT',
  current_stage text,
  notice_days_required int NOT NULL DEFAULT 30,
  notice_days_served int NOT NULL DEFAULT 0,
  is_probation boolean NOT NULL DEFAULT false,
  experience_letter_eligible boolean,
  eligibility_override_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exit_requests_emp_idx ON public.exit_requests(employee_id);
CREATE INDEX IF NOT EXISTS exit_requests_status_idx ON public.exit_requests(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exit_requests TO authenticated;
GRANT ALL ON public.exit_requests TO service_role;
ALTER TABLE public.exit_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_req_self_read" ON public.exit_requests FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "exit_req_mgr_read" ON public.exit_requests FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "exit_req_admin_all" ON public.exit_requests FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE POLICY "exit_req_self_insert" ON public.exit_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "exit_req_self_update_draft" ON public.exit_requests FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id() AND status = 'DRAFT');

CREATE TABLE IF NOT EXISTS public.exit_documents_uploaded (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid NOT NULL REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  kind text NOT NULL, storage_path text NOT NULL,
  uploaded_by uuid, uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exit_docs_exit_idx ON public.exit_documents_uploaded(exit_id);
GRANT SELECT, INSERT, DELETE ON public.exit_documents_uploaded TO authenticated;
GRANT ALL ON public.exit_documents_uploaded TO service_role;
ALTER TABLE public.exit_documents_uploaded ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_docs_read" ON public.exit_documents_uploaded FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.manages_employee_recursive(auth.uid(), r.employee_id)
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))));
CREATE POLICY "exit_docs_write_admin" ON public.exit_documents_uploaded FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.exit_approvals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid NOT NULL REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  stage text NOT NULL, approver_user_id uuid,
  decision public.exit_approval_decision NOT NULL,
  comments text, decided_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exit_appr_exit_idx ON public.exit_approvals(exit_id);
GRANT SELECT, INSERT ON public.exit_approvals TO authenticated;
GRANT ALL ON public.exit_approvals TO service_role;
ALTER TABLE public.exit_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_appr_read" ON public.exit_approvals FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.manages_employee_recursive(auth.uid(), r.employee_id)
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))));

CREATE TABLE IF NOT EXISTS public.exit_clearances (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid NOT NULL REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  dept public.clearance_dept NOT NULL, owner_user_id uuid,
  status public.clearance_status NOT NULL DEFAULT 'PENDING',
  notes text, cleared_at timestamptz, cleared_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exit_id, dept)
);
CREATE INDEX IF NOT EXISTS exit_clr_exit_idx ON public.exit_clearances(exit_id);
GRANT SELECT, INSERT, UPDATE ON public.exit_clearances TO authenticated;
GRANT ALL ON public.exit_clearances TO service_role;
ALTER TABLE public.exit_clearances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_clr_read" ON public.exit_clearances FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.manages_employee_recursive(auth.uid(), r.employee_id)
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))));
CREATE POLICY "exit_clr_write_admin" ON public.exit_clearances FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.exit_assets (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid NOT NULL REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  asset_type text NOT NULL, description text,
  issued_date date, expected_return_date date, returned_date date,
  condition public.asset_condition NOT NULL DEFAULT 'GOOD',
  damage_notes text,
  recovery_amount_paise bigint NOT NULL DEFAULT 0,
  waived boolean NOT NULL DEFAULT false,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exit_asset_exit_idx ON public.exit_assets(exit_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exit_assets TO authenticated;
GRANT ALL ON public.exit_assets TO service_role;
ALTER TABLE public.exit_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_asset_read" ON public.exit_assets FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.manages_employee_recursive(auth.uid(), r.employee_id)
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))));
CREATE POLICY "exit_asset_write_admin" ON public.exit_assets FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.exit_fnf (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid NOT NULL UNIQUE REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  computed_at timestamptz, computed_by uuid,
  total_earnings_paise bigint NOT NULL DEFAULT 0,
  total_recoveries_paise bigint NOT NULL DEFAULT 0,
  net_paise bigint NOT NULL DEFAULT 0,
  snapshot jsonb,
  status public.fnf_status NOT NULL DEFAULT 'DRAFT',
  approved_by uuid, approved_at timestamptz,
  paid_at timestamptz, payment_ref text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.exit_fnf TO authenticated;
GRANT ALL ON public.exit_fnf TO service_role;
ALTER TABLE public.exit_fnf ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_fnf_read" ON public.exit_fnf FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.manages_employee_recursive(auth.uid(), r.employee_id)
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))));
CREATE POLICY "exit_fnf_write_admin" ON public.exit_fnf FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.exit_fnf_lines (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fnf_id uuid NOT NULL REFERENCES public.exit_fnf(id) ON DELETE CASCADE,
  kind public.fnf_line_kind NOT NULL,
  code text NOT NULL, label text NOT NULL,
  amount_paise bigint NOT NULL DEFAULT 0,
  source text, source_ref_id uuid,
  editable_by_hr boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exit_fnf_lines_fnf_idx ON public.exit_fnf_lines(fnf_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exit_fnf_lines TO authenticated;
GRANT ALL ON public.exit_fnf_lines TO service_role;
ALTER TABLE public.exit_fnf_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_fnf_lines_read" ON public.exit_fnf_lines FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_fnf f JOIN public.exit_requests r ON r.id = f.exit_id
    WHERE f.id = fnf_id
      AND (r.employee_id = public.current_employee_id()
        OR public.manages_employee_recursive(auth.uid(), r.employee_id)
        OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))));
CREATE POLICY "exit_fnf_lines_write_admin" ON public.exit_fnf_lines FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.exit_letters (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid NOT NULL REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  letter_kind public.exit_letter_kind NOT NULL,
  version int NOT NULL DEFAULT 1,
  storage_path text, html_content text,
  generated_by uuid, generated_at timestamptz NOT NULL DEFAULT now(),
  signed_at timestamptz
);
CREATE INDEX IF NOT EXISTS exit_letters_exit_idx ON public.exit_letters(exit_id);
GRANT SELECT, INSERT, UPDATE ON public.exit_letters TO authenticated;
GRANT ALL ON public.exit_letters TO service_role;
ALTER TABLE public.exit_letters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_letters_read" ON public.exit_letters FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.manages_employee_recursive(auth.uid(), r.employee_id)
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]))));
CREATE POLICY "exit_letters_write_admin" ON public.exit_letters FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.exit_interviews (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid NOT NULL UNIQUE REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  responses jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.exit_interviews TO authenticated;
GRANT ALL ON public.exit_interviews TO service_role;
ALTER TABLE public.exit_interviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_int_self" ON public.exit_interviews FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.exit_requests r WHERE r.id = exit_id
    AND (r.employee_id = public.current_employee_id()
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))));

CREATE TABLE IF NOT EXISTS public.exit_audit_log (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exit_id uuid REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  actor uuid, action text NOT NULL,
  before_val jsonb, after_val jsonb,
  reason text, ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exit_audit_exit_idx ON public.exit_audit_log(exit_id);
GRANT SELECT, INSERT ON public.exit_audit_log TO authenticated;
GRANT ALL ON public.exit_audit_log TO service_role;
ALTER TABLE public.exit_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exit_audit_read_admin" ON public.exit_audit_log FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));

ALTER TABLE public.salary_settlements ADD COLUMN IF NOT EXISTS exit_id uuid REFERENCES public.exit_requests(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public._touch_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS trg_exit_req_touch ON public.exit_requests;
CREATE TRIGGER trg_exit_req_touch BEFORE UPDATE ON public.exit_requests
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();
DROP TRIGGER IF EXISTS trg_exit_clr_touch ON public.exit_clearances;
CREATE TRIGGER trg_exit_clr_touch BEFORE UPDATE ON public.exit_clearances
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();
DROP TRIGGER IF EXISTS trg_exit_asset_touch ON public.exit_assets;
CREATE TRIGGER trg_exit_asset_touch BEFORE UPDATE ON public.exit_assets
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();
DROP TRIGGER IF EXISTS trg_exit_fnf_touch ON public.exit_fnf;
CREATE TRIGGER trg_exit_fnf_touch BEFORE UPDATE ON public.exit_fnf
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();
DROP TRIGGER IF EXISTS trg_exit_int_touch ON public.exit_interviews;
CREATE TRIGGER trg_exit_int_touch BEFORE UPDATE ON public.exit_interviews
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();

CREATE OR REPLACE FUNCTION public.fn_exit_earned_salary_paise(
  _employee_id uuid, _from_date date, _to_date date, _monthly_paise bigint
) RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH days AS (
    SELECT COUNT(*)::int AS d
    FROM public.attendance_logs
    WHERE employee_id = _employee_id
      AND log_date BETWEEN _from_date AND _to_date
      AND status IN ('PRESENT','HALF_DAY','ON_LEAVE')
  )
  SELECT GREATEST(0, (public.fn_daily_wage_paise(_monthly_paise) * (SELECT d FROM days)))::bigint;
$$;

CREATE OR REPLACE FUNCTION public.fn_exit_notice_recovery_paise(
  _required_days int, _served_days int, _monthly_paise bigint
) RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT GREATEST(0, (public.fn_daily_wage_paise(_monthly_paise) *
    GREATEST(0, COALESCE(_required_days,0) - COALESCE(_served_days,0))))::bigint;
$$;

CREATE OR REPLACE FUNCTION public.fn_exit_clearance_pct(_exit_id uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN COUNT(*) = 0 THEN 0
    ELSE (100 * COUNT(*) FILTER (WHERE status IN ('CLEARED','NA')) / COUNT(*))::int END
  FROM public.exit_clearances WHERE exit_id = _exit_id;
$$;

INSERT INTO public.system_config (scope, scope_id, key, value)
VALUES
  ('GLOBAL', NULL, 'exit.divisor', '30'::jsonb),
  ('GLOBAL', NULL, 'exit.workflow', '["MANAGER","DEPT_HEAD","HR","PAYROLL","FINANCE","FINAL"]'::jsonb),
  ('GLOBAL', NULL, 'exit.clearance_depts', '["MANAGER","HR","IT","FINANCE","ADMIN","ASSET","DOCS","ADVANCE","BOND","ATTENDANCE","LEAVE","WELFARE"]'::jsonb),
  ('GLOBAL', NULL, 'exit.notice_days', '{"R":30,"NR":15,"PROBATION":7}'::jsonb),
  ('GLOBAL', NULL, 'exit.experience_letter.rules', '{"RESIGNATION":"ELIGIBLE","RETIREMENT":"ELIGIBLE","CONTRACT_END":"ELIGIBLE","MUTUAL":"ELIGIBLE","MEDICAL":"ELIGIBLE","DEATH":"ELIGIBLE","TERMINATION":"REVIEW","MISCONDUCT_TERMINATION":"NOT_ELIGIBLE","ABSCONDING":"NOT_ELIGIBLE","PROBATION_RESIGNATION":"REVIEW"}'::jsonb),
  ('GLOBAL', NULL, 'exit.bond.release_rules', '["RESIGNATION","RETIREMENT","CONTRACT_END","MUTUAL","TERMINATION","MEDICAL","DEATH"]'::jsonb),
  ('GLOBAL', NULL, 'exit.bond.forfeit_rules', '["ABSCONDING","MISCONDUCT_TERMINATION","PROBATION_RESIGNATION"]'::jsonb)
ON CONFLICT (scope, scope_id, key) DO NOTHING;
