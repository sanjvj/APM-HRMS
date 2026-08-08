
-- Enums
DO $$ BEGIN
  CREATE TYPE public.referral_lifecycle AS ENUM (
    'SUBMITTED','UNDER_REVIEW','SCREENING','INTERVIEW_SCHEDULED','INTERVIEW_COMPLETED',
    'SELECTED','OFFER_RELEASED','OFFER_ACCEPTED','JOINED','PROBATION','CONFIRMED',
    'REWARD_ELIGIBLE','REWARD_PAID','REJECTED','WITHDRAWN'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.referral_reward_state AS ENUM ('NONE','ELIGIBLE','APPROVED','PAID','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.referral_payout_mode AS ENUM ('SALARY','INCENTIVE','MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Extend referrals table
ALTER TABLE public.referrals
  ADD COLUMN IF NOT EXISTS referral_code text UNIQUE,
  ADD COLUMN IF NOT EXISTS lifecycle_status public.referral_lifecycle NOT NULL DEFAULT 'SUBMITTED',
  ADD COLUMN IF NOT EXISTS current_company text,
  ADD COLUMN IF NOT EXISTS current_designation text,
  ADD COLUMN IF NOT EXISTS experience_years numeric(4,1),
  ADD COLUMN IF NOT EXISTS skills text[],
  ADD COLUMN IF NOT EXISTS preferred_position text,
  ADD COLUMN IF NOT EXISTS preferred_location_id uuid REFERENCES public.locations(id),
  ADD COLUMN IF NOT EXISTS expected_salary_paise bigint,
  ADD COLUMN IF NOT EXISTS notice_period_days int,
  ADD COLUMN IF NOT EXISTS relationship text,
  ADD COLUMN IF NOT EXISTS remarks text,
  ADD COLUMN IF NOT EXISTS resume_path text,
  ADD COLUMN IF NOT EXISTS joined_employee_id uuid REFERENCES public.employees(id),
  ADD COLUMN IF NOT EXISTS joined_on date,
  ADD COLUMN IF NOT EXISTS probation_end_date date,
  ADD COLUMN IF NOT EXISTS confirmed_on date,
  ADD COLUMN IF NOT EXISTS reward_state public.referral_reward_state NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS reward_amount_paise bigint,
  ADD COLUMN IF NOT EXISTS reward_paid_on date,
  ADD COLUMN IF NOT EXISTS reward_payroll_period text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS updated_by uuid;

CREATE INDEX IF NOT EXISTS idx_referrals_lifecycle ON public.referrals(lifecycle_status);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON public.referrals(referrer_employee_id);
CREATE INDEX IF NOT EXISTS idx_referrals_joined_emp ON public.referrals(joined_employee_id);

-- Sequence + code generator
CREATE SEQUENCE IF NOT EXISTS public.referral_code_seq START 1;

CREATE OR REPLACE FUNCTION public.referral_generate_code()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.referral_code IS NULL OR length(trim(NEW.referral_code))=0 THEN
    NEW.referral_code := 'REF-' || to_char(now(),'YYYY') || '-' ||
      lpad(nextval('public.referral_code_seq')::text, 6, '0');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_referral_code ON public.referrals;
CREATE TRIGGER trg_referral_code BEFORE INSERT ON public.referrals
  FOR EACH ROW EXECUTE FUNCTION public.referral_generate_code();

DROP TRIGGER IF EXISTS trg_referrals_updated_at ON public.referrals;
CREATE TRIGGER trg_referrals_updated_at BEFORE UPDATE ON public.referrals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- referral_events (history)
CREATE TABLE IF NOT EXISTS public.referral_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid NOT NULL REFERENCES public.referrals(id) ON DELETE CASCADE,
  from_status public.referral_lifecycle,
  to_status public.referral_lifecycle NOT NULL,
  actor uuid,
  notes text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.referral_events TO authenticated;
GRANT ALL ON public.referral_events TO service_role;
ALTER TABLE public.referral_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "referral_events read own or elevated"
ON public.referral_events FOR SELECT TO authenticated
USING (
  public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
  OR EXISTS (
    SELECT 1 FROM public.referrals r
    JOIN public.employees e ON e.id = r.referrer_employee_id
    WHERE r.id = referral_events.referral_id
      AND (e.user_id = auth.uid()
           OR public.manages_employee_recursive(auth.uid(), e.id))
  )
);

CREATE INDEX IF NOT EXISTS idx_referral_events_ref ON public.referral_events(referral_id, created_at DESC);

-- Auto-log status transitions
CREATE OR REPLACE FUNCTION public.referral_log_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    INSERT INTO public.referral_events(referral_id, from_status, to_status, actor, notes)
    VALUES (NEW.id, NULL, NEW.lifecycle_status, COALESCE(NEW.updated_by, NEW.created_by), 'Referral submitted');
  ELSIF NEW.lifecycle_status IS DISTINCT FROM OLD.lifecycle_status THEN
    INSERT INTO public.referral_events(referral_id, from_status, to_status, actor, notes)
    VALUES (NEW.id, OLD.lifecycle_status, NEW.lifecycle_status, NEW.updated_by, NULL);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_referral_status_log ON public.referrals;
CREATE TRIGGER trg_referral_status_log AFTER INSERT OR UPDATE OF lifecycle_status ON public.referrals
  FOR EACH ROW EXECUTE FUNCTION public.referral_log_status_change();

-- referral_config (single row)
CREATE TABLE IF NOT EXISTS public.referral_config (
  id int PRIMARY KEY DEFAULT 1,
  reward_amount_paise bigint NOT NULL DEFAULT 100000,
  probation_days int NOT NULL DEFAULT 90,
  payout_mode public.referral_payout_mode NOT NULL DEFAULT 'SALARY',
  auto_eligible_on_confirm boolean NOT NULL DEFAULT true,
  stages jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT referral_config_singleton CHECK (id = 1)
);
GRANT SELECT ON public.referral_config TO authenticated;
GRANT ALL ON public.referral_config TO service_role;
ALTER TABLE public.referral_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "referral_config read all" ON public.referral_config
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "referral_config admin write" ON public.referral_config
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

INSERT INTO public.referral_config(id) VALUES (1) ON CONFLICT DO NOTHING;

DROP TRIGGER IF EXISTS trg_referral_config_updated ON public.referral_config;
CREATE TRIGGER trg_referral_config_updated BEFORE UPDATE ON public.referral_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- referral_rewards
CREATE TABLE IF NOT EXISTS public.referral_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid NOT NULL REFERENCES public.referrals(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id),
  amount_paise bigint NOT NULL,
  state public.referral_reward_state NOT NULL DEFAULT 'ELIGIBLE',
  approved_by uuid,
  approved_at timestamptz,
  paid_by uuid,
  paid_at timestamptz,
  payroll_period text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(referral_id)
);
GRANT SELECT, INSERT, UPDATE ON public.referral_rewards TO authenticated;
GRANT ALL ON public.referral_rewards TO service_role;
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "referral_rewards read own or elevated"
ON public.referral_rewards FOR SELECT TO authenticated
USING (
  public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
  OR EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = referral_rewards.employee_id AND e.user_id = auth.uid()
  )
);

CREATE POLICY "referral_rewards admin write"
ON public.referral_rewards FOR ALL TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

DROP TRIGGER IF EXISTS trg_referral_rewards_updated ON public.referral_rewards;
CREATE TRIGGER trg_referral_rewards_updated BEFORE UPDATE ON public.referral_rewards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_referral_rewards_emp ON public.referral_rewards(employee_id, state);
