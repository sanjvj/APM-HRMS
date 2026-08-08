-- 1. Shift assignment policies must recognise code-login users
DROP POLICY IF EXISTS "sa_self_read" ON public.shift_assignments;
DROP POLICY IF EXISTS "sa_manager_read" ON public.shift_assignments;
DROP POLICY IF EXISTS "sa_manager_write" ON public.shift_assignments;

CREATE POLICY "sa_self_read" ON public.shift_assignments
  FOR SELECT TO authenticated
  USING (employee_id = public.employee_id_of_user(auth.uid()));

CREATE POLICY "sa_manager_read" ON public.shift_assignments
  FOR SELECT TO authenticated
  USING (employee_id IN (SELECT employee_id FROM public.get_direct_reports(auth.uid())));

CREATE POLICY "sa_manager_write" ON public.shift_assignments
  FOR ALL TO authenticated
  USING (employee_id IN (SELECT employee_id FROM public.get_direct_reports(auth.uid())))
  WITH CHECK (employee_id IN (SELECT employee_id FROM public.get_direct_reports(auth.uid())));

-- 2. Backfill roles for code-login accounts that have none
INSERT INTO public.user_roles (user_id, role)
SELECT e.code_login_user_id, e.intended_role
FROM public.employees e
WHERE e.is_deleted = false
  AND e.code_login_user_id IS NOT NULL
  AND e.intended_role IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = e.code_login_user_id);

-- 3. Keep code-login account roles in sync with intended_role
CREATE OR REPLACE FUNCTION public.sync_code_login_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.code_login_user_id IS NULL OR NEW.intended_role IS NULL OR NEW.is_deleted THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.code_login_user_id IS NOT DISTINCT FROM OLD.code_login_user_id
     AND NEW.intended_role IS NOT DISTINCT FROM OLD.intended_role THEN
    RETURN NEW;
  END IF;

  DELETE FROM public.user_roles
   WHERE user_id = NEW.code_login_user_id
     AND role <> NEW.intended_role;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
     WHERE user_id = NEW.code_login_user_id AND role = NEW.intended_role
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.code_login_user_id, NEW.intended_role);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_code_login_role ON public.employees;
CREATE TRIGGER trg_sync_code_login_role
AFTER INSERT OR UPDATE OF code_login_user_id, intended_role ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.sync_code_login_role();