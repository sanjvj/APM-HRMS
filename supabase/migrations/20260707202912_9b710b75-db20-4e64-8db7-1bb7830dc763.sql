
-- =========================================================================
-- 1) SECURITY FIX: move encrypted credentials off `employees`
-- =========================================================================
CREATE TABLE public.employee_credentials (
  employee_id uuid PRIMARY KEY REFERENCES public.employees(id) ON DELETE CASCADE,
  pin_encrypted text,
  login_password_encrypted text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- No grants for anon/authenticated — only backend (service_role) may touch this table.
GRANT ALL ON public.employee_credentials TO service_role;
ALTER TABLE public.employee_credentials ENABLE ROW LEVEL SECURITY;
-- No policies => RLS denies all authenticated/anon access by default.

-- Migrate existing data
INSERT INTO public.employee_credentials (employee_id, pin_encrypted, login_password_encrypted, updated_at)
SELECT id, pin_encrypted, login_password_encrypted, now()
FROM public.employees
WHERE pin_encrypted IS NOT NULL OR login_password_encrypted IS NOT NULL
ON CONFLICT (employee_id) DO NOTHING;

-- Rebuild the HR guard trigger without the now-removed columns
CREATE OR REPLACE FUNCTION public.guard_hr_employee_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE is_hr_only boolean;
BEGIN
  IF public.has_role(auth.uid(),'MD') THEN RETURN NEW; END IF;
  SELECT public.has_role(auth.uid(),'HR')
     AND NOT public.has_any_role(auth.uid(),
       ARRAY['MD'::app_role,'LEADER'::app_role,'MANAGER'::app_role,'SUPERVISOR'::app_role])
  INTO is_hr_only;

  IF is_hr_only THEN
    IF NEW.first_name IS DISTINCT FROM OLD.first_name
       OR NEW.last_name IS DISTINCT FROM OLD.last_name
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.phone IS DISTINCT FROM OLD.phone
       OR NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
       OR NEW.date_of_joining IS DISTINCT FROM OLD.date_of_joining
       OR NEW.ctc_paise IS DISTINCT FROM OLD.ctc_paise
       OR NEW.reporting_manager_id IS DISTINCT FROM OLD.reporting_manager_id
       OR NEW.employment_type IS DISTINCT FROM OLD.employment_type
       OR NEW.intended_role IS DISTINCT FROM OLD.intended_role
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'HR may only edit designation, department, location, and lifecycle_stage/status'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Now safe to drop the sensitive columns from employees
ALTER TABLE public.employees
  DROP COLUMN IF EXISTS pin_encrypted,
  DROP COLUMN IF EXISTS login_password_encrypted;

-- =========================================================================
-- 2) SHIFT ASSIGNMENTS (manager assigns shift to direct reports)
-- =========================================================================
CREATE TABLE public.shift_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  period_type text NOT NULL CHECK (period_type IN ('WEEK','MONTH')),
  period_start date NOT NULL,
  period_end date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shift_assignments_range CHECK (period_end >= period_start)
);
CREATE UNIQUE INDEX shift_assignments_unique_period
  ON public.shift_assignments (employee_id, period_type, period_start);
CREATE INDEX shift_assignments_lookup
  ON public.shift_assignments (employee_id, period_start, period_end);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.shift_assignments TO authenticated;
GRANT ALL ON public.shift_assignments TO service_role;
ALTER TABLE public.shift_assignments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.shift_assignments_touch()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER trg_shift_assignments_touch
BEFORE UPDATE ON public.shift_assignments
FOR EACH ROW EXECUTE FUNCTION public.shift_assignments_touch();

-- Policies: self read, direct-manager manage, MD/HR manage all
CREATE POLICY sa_self_read ON public.shift_assignments FOR SELECT TO authenticated
USING (employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid()));

CREATE POLICY sa_manager_read ON public.shift_assignments FOR SELECT TO authenticated
USING (
  employee_id IN (
    SELECT e.id FROM public.employees e
    WHERE e.reporting_manager_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  )
);

CREATE POLICY sa_manager_write ON public.shift_assignments FOR ALL TO authenticated
USING (
  employee_id IN (
    SELECT e.id FROM public.employees e
    WHERE e.reporting_manager_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  )
)
WITH CHECK (
  employee_id IN (
    SELECT e.id FROM public.employees e
    WHERE e.reporting_manager_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  )
);

CREATE POLICY sa_admin_all ON public.shift_assignments FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'MD') OR public.has_role(auth.uid(),'HR'))
WITH CHECK (public.has_role(auth.uid(),'MD') OR public.has_role(auth.uid(),'HR'));

-- =========================================================================
-- 3) get_effective_shift helper (used by late-fine + permission-window logic)
-- =========================================================================
CREATE OR REPLACE FUNCTION public.get_effective_shift(_employee_id uuid, _on_date date)
RETURNS TABLE(start_time time, end_time time, break_minutes int, source text)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
    SELECT sa.start_time, sa.end_time, 60::int, 'assignment'::text
    FROM public.shift_assignments sa
    WHERE sa.employee_id = _employee_id
      AND _on_date BETWEEN sa.period_start AND sa.period_end
    ORDER BY (sa.period_type = 'WEEK') DESC, sa.period_start DESC
    LIMIT 1;
  IF NOT FOUND THEN
    RETURN QUERY
      SELECT s.start_time::time, s.end_time::time, COALESCE(s.break_minutes, 60)::int, 'default'::text
      FROM public.employee_shifts es
      JOIN public.shifts s ON s.id = es.shift_id
      WHERE es.employee_id = _employee_id
        AND es.effective_from <= _on_date
        AND (es.effective_to IS NULL OR es.effective_to >= _on_date)
      ORDER BY es.effective_from DESC
      LIMIT 1;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_effective_shift(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_effective_shift(uuid, date) TO authenticated, service_role;
