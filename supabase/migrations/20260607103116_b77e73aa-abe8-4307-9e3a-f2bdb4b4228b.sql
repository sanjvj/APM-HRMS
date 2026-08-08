
-- Allow code-login users to read their own employee row and resolve their employee id.
DROP POLICY IF EXISTS "self read employee" ON public.employees;
CREATE POLICY "self read employee" ON public.employees
  FOR SELECT
  USING (user_id = auth.uid() OR code_login_user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.current_employee_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT id FROM public.employees
  WHERE user_id = auth.uid() OR code_login_user_id = auth.uid()
  LIMIT 1;
$function$;
