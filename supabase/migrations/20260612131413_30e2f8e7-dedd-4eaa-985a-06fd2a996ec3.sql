ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS is_legacy_employee boolean NOT NULL DEFAULT false;

ALTER TABLE public.onboarding
  ADD COLUMN IF NOT EXISTS videos_waived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS videos_waived_reason text,
  ADD COLUMN IF NOT EXISTS videos_waived_by uuid,
  ADD COLUMN IF NOT EXISTS videos_waived_at timestamptz;