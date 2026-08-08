REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.has_any_role(uuid, public.app_role[]) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.current_employee_id() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.manages_employee(uuid, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.manages_employee_recursive(uuid, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_all_subordinates(uuid) FROM authenticated;