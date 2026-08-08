GRANT EXECUTE ON FUNCTION public.current_employee_id() TO authenticated;

NOTIFY pgrst, 'reload schema';