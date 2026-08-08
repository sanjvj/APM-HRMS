DROP POLICY IF EXISTS "exec read all employees" ON public.employees;
DROP POLICY IF EXISTS "admin write employees" ON public.employees;

CREATE POLICY "exec read all employees"
ON public.employees
AS PERMISSIVE
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = ANY (ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[])
  )
);

CREATE POLICY "admin write employees"
ON public.employees
AS PERMISSIVE
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = ANY (ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[])
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = ANY (ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[])
  )
);

REVOKE USAGE ON SCHEMA private FROM anon;
REVOKE EXECUTE ON FUNCTION private.current_employee_id() FROM PUBLIC, anon;

NOTIFY pgrst, 'reload schema';