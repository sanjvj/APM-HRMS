-- 1) employment_type enum
DO $$ BEGIN
  CREATE TYPE public.employment_type AS ENUM ('NR', 'R');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2) New columns on employees
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS employment_type public.employment_type NOT NULL DEFAULT 'NR',
  ADD COLUMN IF NOT EXISTS intended_role public.app_role;

-- 3) Self-manager CHECK
ALTER TABLE public.employees
  DROP CONSTRAINT IF EXISTS employees_no_self_manager;
ALTER TABLE public.employees
  ADD CONSTRAINT employees_no_self_manager
  CHECK (reporting_manager_id IS NULL OR reporting_manager_id <> id);

-- 4) Unique active employee_code + unique email (case-insensitive, ignoring deleted rows)
CREATE UNIQUE INDEX IF NOT EXISTS employees_employee_code_active_uidx
  ON public.employees (employee_code) WHERE is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS employees_email_active_uidx
  ON public.employees (lower(email)) WHERE is_deleted = false AND email IS NOT NULL;

-- 5) Cycle-detection helper (SECURITY DEFINER to bypass RLS during validation)
CREATE OR REPLACE FUNCTION public.would_create_cycle(_employee_id uuid, _new_manager_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cur uuid := _new_manager_id;
  hops int := 0;
BEGIN
  IF _new_manager_id IS NULL THEN RETURN false; END IF;
  IF _new_manager_id = _employee_id THEN RETURN true; END IF;
  WHILE cur IS NOT NULL AND hops < 50 LOOP
    IF cur = _employee_id THEN RETURN true; END IF;
    SELECT reporting_manager_id INTO cur FROM public.employees WHERE id = cur;
    hops := hops + 1;
  END LOOP;
  RETURN false;
END $$;

-- 6) Hierarchy validation trigger
CREATE OR REPLACE FUNCTION public.validate_employee_hierarchy()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  mgr public.employees%ROWTYPE;
BEGIN
  IF NEW.reporting_manager_id IS NOT NULL THEN
    IF NEW.reporting_manager_id = NEW.id THEN
      RAISE EXCEPTION 'Employee cannot be their own manager' USING ERRCODE = 'check_violation';
    END IF;

    SELECT * INTO mgr FROM public.employees WHERE id = NEW.reporting_manager_id;
    IF NOT FOUND OR mgr.is_deleted THEN
      RAISE EXCEPTION 'Selected manager does not exist' USING ERRCODE = 'foreign_key_violation';
    END IF;

    IF TG_OP = 'UPDATE' AND public.would_create_cycle(NEW.id, NEW.reporting_manager_id) THEN
      RAISE EXCEPTION 'Cannot assign a manager from this employee''s own reporting tree' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validate_employee_hierarchy ON public.employees;
CREATE TRIGGER trg_validate_employee_hierarchy
  BEFORE INSERT OR UPDATE OF reporting_manager_id, id ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.validate_employee_hierarchy();

-- 7) Employee code auto-generator (APM001, APM002, ...)
CREATE OR REPLACE FUNCTION public.generate_employee_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  next_num int;
BEGIN
  IF NEW.employee_code IS NULL OR length(trim(NEW.employee_code)) = 0 THEN
    SELECT COALESCE(MAX(NULLIF(regexp_replace(employee_code, '\D', '', 'g'), '')::int), 0) + 1
      INTO next_num
      FROM public.employees
      WHERE employee_code ~ '^APM\d+$';
    NEW.employee_code := 'APM' || lpad(next_num::text, 3, '0');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_generate_employee_code ON public.employees;
CREATE TRIGGER trg_generate_employee_code
  BEFORE INSERT ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.generate_employee_code();

-- 8) Updated handle_new_user: link to existing employee by email + apply intended_role
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  matched public.employees%ROWTYPE;
BEGIN
  -- Default EMPLOYEE role for everyone
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'EMPLOYEE')
  ON CONFLICT DO NOTHING;

  -- Try to link to an existing unlinked employee row by email
  IF NEW.email IS NOT NULL THEN
    SELECT * INTO matched
    FROM public.employees
    WHERE lower(email) = lower(NEW.email)
      AND user_id IS NULL
      AND is_deleted = false
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.employees SET user_id = NEW.id WHERE id = matched.id;

      IF matched.intended_role IS NOT NULL AND matched.intended_role <> 'EMPLOYEE' THEN
        INSERT INTO public.user_roles (user_id, role)
        VALUES (NEW.id, matched.intended_role)
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END $$;

-- Ensure the trigger exists on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();