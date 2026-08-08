ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.clear_my_must_change_password()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.employees
     SET must_change_password = false
   WHERE (user_id = auth.uid() OR code_login_user_id = auth.uid());
$$;

REVOKE ALL ON FUNCTION public.clear_my_must_change_password() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clear_my_must_change_password() TO authenticated;