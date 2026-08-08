
DO $$ BEGIN
  CREATE TYPE public.employee_lifecycle_stage AS ENUM ('TRAINING','ONBOARDING','ACTIVE','REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS lifecycle_stage public.employee_lifecycle_stage NOT NULL DEFAULT 'TRAINING',
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason_text text,
  ADD COLUMN IF NOT EXISTS scheduled_deletion_at timestamptz;

UPDATE public.employees SET lifecycle_stage = 'ACTIVE'
  WHERE lifecycle_stage = 'TRAINING';

ALTER TABLE public.onboarding
  ADD COLUMN IF NOT EXISTS training_decision text CHECK (training_decision IN ('APPROVED','REJECTED') OR training_decision IS NULL),
  ADD COLUMN IF NOT EXISTS training_decided_at timestamptz,
  ADD COLUMN IF NOT EXISTS training_decided_by uuid;

INSERT INTO public.system_config (key, value, scope, is_active)
SELECT 'onboarding.rejection_grace_days', '7'::jsonb, 'GLOBAL', true
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_config WHERE key = 'onboarding.rejection_grace_days' AND scope = 'GLOBAL'
);

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
