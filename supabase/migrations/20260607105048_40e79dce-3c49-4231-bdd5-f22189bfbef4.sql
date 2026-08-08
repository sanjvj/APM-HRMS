GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_any_role(uuid, public.app_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_employee_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.manages_employee(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manages_employee_recursive(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_all_subordinates(uuid) TO authenticated;