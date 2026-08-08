DROP POLICY IF EXISTS "manager read team" ON public.employees;

CREATE POLICY "manager read direct reports"
ON public.employees
AS PERMISSIVE
FOR SELECT
TO authenticated
USING (
  reporting_manager_id = public.current_employee_id()
);

NOTIFY pgrst, 'reload schema';