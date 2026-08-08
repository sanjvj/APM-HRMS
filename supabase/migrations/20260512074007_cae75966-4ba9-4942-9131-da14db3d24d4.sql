-- Admin-managed allow-list of email addresses that may bypass the employee directory check at signup.
CREATE TABLE IF NOT EXISTS public.signup_overrides (
  email text PRIMARY KEY,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

ALTER TABLE public.signup_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin all signup overrides" ON public.signup_overrides;
CREATE POLICY "admin all signup overrides"
  ON public.signup_overrides
  FOR ALL
  TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]));

-- Replace handle_new_user with a stricter version that blocks signups for unknown emails.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  matched public.employees%ROWTYPE;
  is_override boolean := false;
BEGIN
  IF NEW.email IS NULL THEN
    RAISE EXCEPTION 'Email is required to create an account'
      USING ERRCODE = 'check_violation';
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

  -- Default EMPLOYEE role for everyone allowed through.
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
END $$;