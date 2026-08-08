
REVOKE EXECUTE ON FUNCTION public.guard_last_super_admin_delete() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_last_super_admin_update() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_employee_user_link()      FROM PUBLIC, anon, authenticated;
