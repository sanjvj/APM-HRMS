DROP POLICY IF EXISTS "manager read direct reports" ON public.employees;

NOTIFY pgrst, 'reload schema';