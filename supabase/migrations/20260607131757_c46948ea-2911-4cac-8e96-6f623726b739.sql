GRANT EXECUTE ON FUNCTION public.manages_employee_recursive(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manages_employee(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_all_subordinates(uuid) TO authenticated;