REVOKE EXECUTE ON FUNCTION public.clear_my_must_change_password() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.clear_my_must_change_password() TO authenticated, service_role;