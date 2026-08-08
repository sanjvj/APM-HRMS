
-- Enums
DO $$ BEGIN
  CREATE TYPE public.annual_appraisal_tier AS ENUM ('OPTIMISTIC','MODERATE','CONSERVATIVE','PIP');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.annual_appraisal_status AS ENUM (
    'DRAFT','AWAITING_MANAGER','AWAITING_LEADER','AWAITING_HR','FINALIZED','REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Table
CREATE TABLE IF NOT EXISTS public.annual_appraisals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appraisal_year int NOT NULL,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  employment_type_snapshot text,
  working_days int NOT NULL DEFAULT 0,
  leave_days int NOT NULL DEFAULT 0,
  eligible boolean NOT NULL DEFAULT false,
  active_months int NOT NULL DEFAULT 0,
  total_score numeric NOT NULL DEFAULT 0,
  yearly_average numeric,
  tier public.annual_appraisal_tier,
  self_assessment text,
  manager_summary text,
  kra_summary jsonb,
  recommended_pct numeric,
  md_override boolean NOT NULL DEFAULT false,
  increment_pct_final numeric,
  increment_amount_paise bigint,
  effective_date date,
  previous_ctc_paise bigint,
  new_ctc_paise bigint,
  status public.annual_appraisal_status NOT NULL DEFAULT 'DRAFT',
  manager_submitted_at timestamptz,
  leader_approved_at timestamptz,
  hr_recorded_at timestamptz,
  rejection_reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, appraisal_year)
);

CREATE INDEX IF NOT EXISTS annual_appraisals_year_idx ON public.annual_appraisals(appraisal_year);
CREATE INDEX IF NOT EXISTS annual_appraisals_status_idx ON public.annual_appraisals(status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.annual_appraisals TO authenticated;
GRANT ALL ON public.annual_appraisals TO service_role;

ALTER TABLE public.annual_appraisals ENABLE ROW LEVEL SECURITY;

-- RLS: employee reads own
CREATE POLICY "annual_appraisals_employee_read_own"
ON public.annual_appraisals FOR SELECT TO authenticated
USING (employee_id = public.current_employee_id());

-- Employee updates only self_assessment while DRAFT / AWAITING_MANAGER via app; use full update guard here:
CREATE POLICY "annual_appraisals_employee_update_self_assessment"
ON public.annual_appraisals FOR UPDATE TO authenticated
USING (employee_id = public.current_employee_id() AND status IN ('DRAFT','AWAITING_MANAGER'))
WITH CHECK (employee_id = public.current_employee_id() AND status IN ('DRAFT','AWAITING_MANAGER'));

-- Manager (subtree) read + insert/update for their reports
CREATE POLICY "annual_appraisals_manager_read_subtree"
ON public.annual_appraisals FOR SELECT TO authenticated
USING (public.is_in_my_subtree(auth.uid(), employee_id));

CREATE POLICY "annual_appraisals_manager_write_subtree"
ON public.annual_appraisals FOR INSERT TO authenticated
WITH CHECK (public.is_in_my_subtree(auth.uid(), employee_id));

CREATE POLICY "annual_appraisals_manager_update_subtree"
ON public.annual_appraisals FOR UPDATE TO authenticated
USING (public.is_in_my_subtree(auth.uid(), employee_id))
WITH CHECK (public.is_in_my_subtree(auth.uid(), employee_id));

-- HR and MD: full read/write
CREATE POLICY "annual_appraisals_hr_md_read"
ON public.annual_appraisals FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]));

CREATE POLICY "annual_appraisals_hr_md_write"
ON public.annual_appraisals FOR ALL TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]));

-- updated_at trigger
DROP TRIGGER IF EXISTS trg_annual_appraisals_touch ON public.annual_appraisals;
CREATE TRIGGER trg_annual_appraisals_touch
BEFORE UPDATE ON public.annual_appraisals
FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();

-- Eligibility helper
CREATE OR REPLACE FUNCTION public.fn_annual_eligibility(_emp uuid, _year int)
RETURNS TABLE(working_days int, leave_days int, employment_type text, eligible boolean)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  et text;
  wd int;
  ld int;
BEGIN
  SELECT e.employment_type::text INTO et FROM public.employees e WHERE e.id = _emp;
  SELECT COUNT(*)::int INTO wd
    FROM public.attendance_logs
   WHERE employee_id = _emp
     AND EXTRACT(YEAR FROM log_date) = _year
     AND status IN ('PRESENT'::attendance_status,'HALF_DAY'::attendance_status);
  SELECT COUNT(*)::int INTO ld
    FROM public.attendance_logs
   WHERE employee_id = _emp
     AND EXTRACT(YEAR FROM log_date) = _year
     AND status = 'ON_LEAVE'::attendance_status;
  working_days := wd;
  leave_days := ld;
  employment_type := et;
  IF et = 'R' THEN
    eligible := wd >= 300;
  ELSIF et = 'NR' THEN
    eligible := (wd >= 300) AND ((wd + ld) >= 364);
  ELSE
    eligible := wd >= 300;
  END IF;
  RETURN NEXT;
END $$;

-- Score helper (from monthly_reviews)
CREATE OR REPLACE FUNCTION public.fn_annual_score(_emp uuid, _year int)
RETURNS TABLE(total numeric, active_months int, average numeric)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tot numeric := 0;
  cnt int := 0;
BEGIN
  SELECT COALESCE(SUM(final_score),0), COUNT(*) INTO tot, cnt
    FROM public.monthly_reviews
   WHERE reviewee_id = _emp
     AND status = 'submitted'
     AND final_score IS NOT NULL
     AND review_month LIKE (_year::text || '-%');
  total := tot;
  active_months := cnt;
  average := CASE WHEN cnt > 0 THEN round((tot / cnt)::numeric, 2) ELSE NULL END;
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION public.fn_annual_tier(_avg numeric)
RETURNS public.annual_appraisal_tier
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN _avg IS NULL THEN NULL
    WHEN _avg >= 88 THEN 'OPTIMISTIC'::public.annual_appraisal_tier
    WHEN _avg >= 75 THEN 'MODERATE'::public.annual_appraisal_tier
    WHEN _avg >= 60 THEN 'CONSERVATIVE'::public.annual_appraisal_tier
    ELSE 'PIP'::public.annual_appraisal_tier
  END;
$$;

-- HR finalization RPC
CREATE OR REPLACE FUNCTION public.fn_apply_annual_increment(_appraisal_id uuid, _effective_date date)
RETURNS public.annual_appraisals
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r public.annual_appraisals;
  prev bigint;
  new_ctc bigint;
  inc_amt bigint;
BEGIN
  IF NOT public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]) THEN
    RAISE EXCEPTION 'Only HR or MD may record increments' USING ERRCODE='insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.annual_appraisals WHERE id = _appraisal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Appraisal not found'; END IF;
  IF r.status <> 'AWAITING_HR'::public.annual_appraisal_status THEN
    RAISE EXCEPTION 'Appraisal must be AWAITING_HR to finalize (current: %)', r.status;
  END IF;
  IF r.increment_pct_final IS NULL THEN
    RAISE EXCEPTION 'Increment percent not set';
  END IF;

  SELECT ctc_paise INTO prev FROM public.employees WHERE id = r.employee_id;
  prev := COALESCE(prev, 0);
  new_ctc := floor(prev::numeric * (1 + r.increment_pct_final/100.0))::bigint;
  inc_amt := new_ctc - prev;

  UPDATE public.employees SET ctc_paise = new_ctc WHERE id = r.employee_id;

  UPDATE public.annual_appraisals
     SET previous_ctc_paise = prev,
         new_ctc_paise = new_ctc,
         increment_amount_paise = inc_amt,
         effective_date = _effective_date,
         status = 'FINALIZED'::public.annual_appraisal_status,
         hr_recorded_at = now()
   WHERE id = _appraisal_id
   RETURNING * INTO r;

  INSERT INTO public.audit_logs(actor_user_id, action, entity_type, entity_id, before, after)
  VALUES (auth.uid(), 'annual_increment.finalize', 'annual_appraisals', _appraisal_id,
          jsonb_build_object('ctc_paise', prev),
          jsonb_build_object('ctc_paise', new_ctc, 'pct', r.increment_pct_final, 'effective_date', _effective_date));

  RETURN r;
END $$;

GRANT EXECUTE ON FUNCTION public.fn_annual_eligibility(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_annual_score(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_annual_tier(numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_apply_annual_increment(uuid, date) TO authenticated;
