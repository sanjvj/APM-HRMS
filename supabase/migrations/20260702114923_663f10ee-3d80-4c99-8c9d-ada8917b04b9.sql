
-- 1) Rename enum values to lowercase 5-state workflow
ALTER TYPE public.advance_status RENAME TO advance_status_old;

CREATE TYPE public.advance_status AS ENUM (
  'pending_nominee','pending_hr','approved','rejected','repaid'
);

ALTER TABLE public.salary_advances
  ALTER COLUMN status DROP DEFAULT,
  ALTER COLUMN status TYPE public.advance_status USING (
    CASE status::text
      WHEN 'REQUESTED'             THEN 'pending_nominee'
      WHEN 'ATTESTER_APPROVED'     THEN 'pending_hr'
      WHEN 'ADMIN_APPROVED'        THEN 'approved'
      WHEN 'ACTIVE'                THEN 'approved'
      WHEN 'RECOVERED'             THEN 'repaid'
      WHEN 'FALLBACK_TO_ATTESTER'  THEN 'repaid'
      WHEN 'REJECTED'              THEN 'rejected'
      WHEN 'CANCELLED'             THEN 'rejected'
    END::public.advance_status
  ),
  ALTER COLUMN status SET DEFAULT 'pending_nominee';

DROP TYPE public.advance_status_old;

-- 2) Friendly alias columns (generated so legacy code + new code both work)
ALTER TABLE public.salary_advances
  ADD COLUMN nominee_id uuid
    GENERATED ALWAYS AS (attester_employee_id) STORED,
  ADD COLUMN repayment_months integer
    GENERATED ALWAYS AS (recovery_months) STORED,
  ADD COLUMN monthly_deduction_amount numeric(14,2)
    GENERATED ALWAYS AS ((per_month_paise::numeric) / 100.0) STORED;

CREATE INDEX IF NOT EXISTS salary_advances_nominee_idx
  ON public.salary_advances(nominee_id);

-- 3) Only one active advance per employee
CREATE UNIQUE INDEX IF NOT EXISTS salary_advances_one_active_per_emp
  ON public.salary_advances(employee_id)
  WHERE status IN ('pending_nominee','pending_hr','approved');

-- 4) Enforce linear status transitions
CREATE OR REPLACE FUNCTION public.guard_advance_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NOT (
      (OLD.status = 'pending_nominee' AND NEW.status IN ('pending_hr','rejected'))
      OR (OLD.status = 'pending_hr'   AND NEW.status IN ('approved','rejected'))
      OR (OLD.status = 'approved'     AND NEW.status = 'repaid')
    ) THEN
      RAISE EXCEPTION 'Invalid advance status transition: % -> %', OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_advance_transition ON public.salary_advances;
CREATE TRIGGER trg_guard_advance_transition
  BEFORE UPDATE ON public.salary_advances
  FOR EACH ROW EXECUTE FUNCTION public.guard_advance_transition();

-- 5) Refresh RLS policies with the new hierarchy (Employee -> Nominee -> HR, MD override)
DROP POLICY IF EXISTS "admin all advances"    ON public.salary_advances;
DROP POLICY IF EXISTS "attester update advances" ON public.salary_advances;
DROP POLICY IF EXISTS "exec read advances"    ON public.salary_advances;
DROP POLICY IF EXISTS "mgr read advances"     ON public.salary_advances;
DROP POLICY IF EXISTS "self insert advances"  ON public.salary_advances;
DROP POLICY IF EXISTS "self read advances"    ON public.salary_advances;

CREATE POLICY "advances: MD and HR full access"
  ON public.salary_advances FOR ALL
  USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]));

CREATE POLICY "advances: employee reads own or as nominee"
  ON public.salary_advances FOR SELECT
  USING (
    employee_id = public.current_employee_id()
    OR attester_employee_id = public.current_employee_id()
  );

CREATE POLICY "advances: employee submits own"
  ON public.salary_advances FOR INSERT
  WITH CHECK (employee_id = public.current_employee_id());

CREATE POLICY "advances: nominee decides while pending_nominee"
  ON public.salary_advances FOR UPDATE
  USING (
    attester_employee_id = public.current_employee_id()
    AND status = 'pending_nominee'
  )
  WITH CHECK (
    attester_employee_id = public.current_employee_id()
    AND status IN ('pending_hr','rejected')
  );

CREATE POLICY "advances: requester cancels while pending_nominee"
  ON public.salary_advances FOR UPDATE
  USING (
    employee_id = public.current_employee_id()
    AND status = 'pending_nominee'
  )
  WITH CHECK (
    employee_id = public.current_employee_id()
    AND status = 'rejected'
  );
