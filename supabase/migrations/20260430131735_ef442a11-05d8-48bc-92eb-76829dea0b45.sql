DROP POLICY IF EXISTS "exec read all employees" ON public.employees;
DROP POLICY IF EXISTS "admin write employees" ON public.employees;

CREATE POLICY "exec read all employees"
ON public.employees
FOR SELECT
TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::public.app_role[]));

CREATE POLICY "admin write employees"
ON public.employees
FOR ALL
TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

NOTIFY pgrst, 'reload schema';