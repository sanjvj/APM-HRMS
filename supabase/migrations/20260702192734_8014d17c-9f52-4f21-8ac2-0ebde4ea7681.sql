CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  matched public.employees%ROWTYPE;
  is_override boolean := false;
  is_synthetic boolean := false;
BEGIN
  IF NEW.email IS NULL THEN
    RAISE EXCEPTION 'Email is required to create an account'
      USING ERRCODE = 'check_violation';
  END IF;

  is_synthetic := lower(NEW.email) LIKE '%@apm-login.local';

  IF is_synthetic THEN
    -- Synthetic APM-code logins: role assignment is handled by the
    -- employees-admin function based on employees.intended_role.
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.signup_overrides
    WHERE lower(email) = lower(NEW.email)
  ) INTO is_override;

  SELECT * INTO matched
  FROM public.employees
  WHERE lower(email) = lower(NEW.email)
    AND user_id IS NULL
    AND is_deleted = false
  LIMIT 1;

  IF NOT FOUND AND NOT is_override THEN
    RAISE EXCEPTION 'This email is not approved by HR. Please contact HR to be added before signing up.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF FOUND THEN
    UPDATE public.employees SET user_id = NEW.id WHERE id = matched.id;

    IF matched.intended_role IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (NEW.id, matched.intended_role)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END $function$;