
-- 1. Add code+PIN login columns to employees
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS code_login_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS code_login_user_id uuid,
  ADD COLUMN IF NOT EXISTS pin_set_at timestamptz,
  ADD COLUMN IF NOT EXISTS pin_set_by uuid;

-- Ensure one synthetic auth user per employee
CREATE UNIQUE INDEX IF NOT EXISTS employees_code_login_user_uidx
  ON public.employees (code_login_user_id)
  WHERE code_login_user_id IS NOT NULL;

-- 2. Update handle_new_user to allow synthetic @apm-login.local accounts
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

  -- Synthetic code+PIN logins use the reserved @apm-login.local domain.
  -- They are provisioned by the employees-admin edge function which has
  -- already validated the link; the trigger just lets them pass.
  is_synthetic := lower(NEW.email) LIKE '%@apm-login.local';

  IF is_synthetic THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'EMPLOYEE')
    ON CONFLICT DO NOTHING;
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

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'EMPLOYEE')
  ON CONFLICT DO NOTHING;

  IF FOUND THEN
    UPDATE public.employees SET user_id = NEW.id WHERE id = matched.id;

    IF matched.intended_role IS NOT NULL AND matched.intended_role <> 'EMPLOYEE' THEN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (NEW.id, matched.intended_role)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END $function$;
