ALTER FUNCTION public.has_any_role(uuid, public.app_role[]) SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.has_any_role(uuid, public.app_role[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_any_role(uuid, public.app_role[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_any_role(uuid, public.app_role[]) TO authenticated;