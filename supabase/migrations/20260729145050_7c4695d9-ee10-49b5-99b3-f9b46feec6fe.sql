-- 1. Resolve the manager through employee_id_of_user so code-login accounts
--    (code_login_user_id) work everywhere this function is used, not just
--    accounts linked via employees.user_id.
CREATE OR REPLACE FUNCTION public.manages_employee_recursive(_manager_user uuid, _employee_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH mgr AS (
    SELECT public.employee_id_of_user(_manager_user) AS id
  )
  SELECT EXISTS (
    SELECT 1
    FROM mgr
    JOIN public.get_all_subordinates(mgr.id) sub ON sub.employee_id = _employee_id
    WHERE mgr.id IS NOT NULL
  );
$function$;

-- 2. duty_roster manager SELECT policy passed an employee id into a function
--    that expects a user id, so it never matched. Pass auth.uid().
DROP POLICY IF EXISTS duty_roster_select_manager ON public.duty_roster;

CREATE POLICY duty_roster_select_manager
ON public.duty_roster
FOR SELECT
TO authenticated
USING (public.manages_employee_recursive(auth.uid(), employee_id));