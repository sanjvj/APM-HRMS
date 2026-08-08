ALTER TABLE public.appraisals
  ADD COLUMN IF NOT EXISTS kra_score numeric,
  ADD COLUMN IF NOT EXISTS skills_score numeric,
  ADD COLUMN IF NOT EXISTS attitude_score numeric;

CREATE INDEX IF NOT EXISTS idx_points_ledger_employee_reason ON public.points_ledger (employee_id, reason);

CREATE OR REPLACE FUNCTION public.appraisal_cycle_month(_cycle text, _fallback timestamptz)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  d date;
BEGIN
  BEGIN
    d := to_date(_cycle, 'Mon-YYYY');
  EXCEPTION WHEN OTHERS THEN
    d := NULL;
  END;
  IF d IS NULL THEN
    d := date_trunc('month', COALESCE(_fallback, now()))::date;
  END IF;
  RETURN date_trunc('month', d)::date;
END;
$$;

CREATE OR REPLACE FUNCTION public.appraisal_points_for_rating(_rating numeric)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _rating IS NULL THEN 0
    WHEN _rating >= 5 THEN 25
    WHEN _rating >= 4 THEN 15
    WHEN _rating >= 3 THEN 5
    WHEN _rating >= 2 THEN -5
    ELSE -15
  END;
$$;

CREATE OR REPLACE FUNCTION public.recompute_employee_appraisal_state(_employee_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  latest   record;
  kra      numeric;
  skills   numeric;
  attitude numeric;
  overall  numeric;
  settings record;
  emp      record;
  exempt   boolean := false;
  v_reason text := NULL;
  managed  text[] := ARRAY['FIRST_STEPS','CRAFT_MASTER','CULTURE_STAR','TRIPLE_CROWN','MAESTRO','DIAMOND_ELITE'];
BEGIN
  IF _employee_id IS NULL THEN RETURN; END IF;

  SELECT * INTO settings FROM public.appraisal_settings LIMIT 1;
  SELECT * INTO emp FROM public.employees WHERE id = _employee_id;

  SELECT a.* INTO latest
  FROM public.appraisals a
  WHERE a.employee_id = _employee_id AND a.status = 'APPROVED'
  ORDER BY public.appraisal_cycle_month(a.cycle, a.created_at) DESC, a.created_at DESC
  LIMIT 1;

  -- Rebuild appraisal points from scratch for this employee.
  DELETE FROM public.points_ledger WHERE employee_id = _employee_id AND reason = 'APPRAISAL';

  INSERT INTO public.points_ledger (employee_id, period_month, delta, reason, source)
  SELECT a.employee_id,
         public.appraisal_cycle_month(a.cycle, a.created_at),
         public.appraisal_points_for_rating(a.rating),
         'APPRAISAL',
         'appraisal:' || a.id::text
  FROM public.appraisals a
  WHERE a.employee_id = _employee_id
    AND a.status = 'APPROVED'
    AND public.appraisal_points_for_rating(a.rating) <> 0;

  IF latest IS NULL THEN
    DELETE FROM public.employee_appraisal_state WHERE employee_id = _employee_id;
    DELETE FROM public.employee_appraisal_badges
      WHERE employee_id = _employee_id AND badge_code = ANY(managed);
    RETURN;
  END IF;

  kra      := COALESCE(latest.kra_score, COALESCE(latest.rating, 0) * 20);
  skills   := COALESCE(latest.skills_score, COALESCE(latest.rating, 0) * 20);
  attitude := COALESCE(latest.attitude_score, COALESCE(latest.rating, 0) * 20);
  overall  := ROUND(kra * 0.5 + skills * 0.3 + attitude * 0.2, 2);

  IF COALESCE(settings.md_chairman_exempt, true)
     AND upper(COALESCE(emp.intended_role::text, '')) IN ('MD', 'CHAIRMAN') THEN
    exempt := true;
    v_reason := 'MD & Chairman are exempt from the increment template (profit, not salary).';
  END IF;

  INSERT INTO public.employee_appraisal_state AS s (
    employee_id, overall_score, kra_score, skills_score, attitude_score,
    hike_budget_pct, exempt_flag, exempt_reason, last_computed_at
  ) VALUES (
    _employee_id, overall, kra, skills, attitude,
    COALESCE(settings.hike_budget_pct_default, 0), exempt, v_reason, now()
  )
  ON CONFLICT (employee_id) DO UPDATE SET
    overall_score   = EXCLUDED.overall_score,
    kra_score       = EXCLUDED.kra_score,
    skills_score    = EXCLUDED.skills_score,
    attitude_score  = EXCLUDED.attitude_score,
    hike_budget_pct = EXCLUDED.hike_budget_pct,
    exempt_flag     = EXCLUDED.exempt_flag,
    exempt_reason   = EXCLUDED.exempt_reason,
    last_computed_at= now();

  -- Recompute automatic badges (manual badges such as GOLD_STAR are untouched).
  DELETE FROM public.employee_appraisal_badges
    WHERE employee_id = _employee_id AND badge_code = ANY(managed);

  INSERT INTO public.employee_appraisal_badges (employee_id, badge_code)
  SELECT _employee_id, code FROM (
    SELECT 'FIRST_STEPS'::text AS code, true AS ok
    UNION ALL SELECT 'CRAFT_MASTER',  skills   >= 90
    UNION ALL SELECT 'CULTURE_STAR',  attitude >= 85
    UNION ALL SELECT 'TRIPLE_CROWN',  kra >= 80 AND skills >= 80 AND attitude >= 80
    UNION ALL SELECT 'MAESTRO',       overall  >= 90
    UNION ALL SELECT 'DIAMOND_ELITE', overall  >= 95
  ) b
  WHERE b.ok
    AND EXISTS (SELECT 1 FROM public.appraisal_badges ab WHERE ab.code = b.code)
  ON CONFLICT DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_employee_appraisal_state(uuid) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.appraisals_sync_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_employee_appraisal_state(OLD.employee_id);
    RETURN OLD;
  END IF;
  PERFORM public.recompute_employee_appraisal_state(NEW.employee_id);
  IF TG_OP = 'UPDATE' AND OLD.employee_id IS DISTINCT FROM NEW.employee_id THEN
    PERFORM public.recompute_employee_appraisal_state(OLD.employee_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appraisals_sync_state ON public.appraisals;
CREATE TRIGGER trg_appraisals_sync_state
AFTER INSERT OR UPDATE OR DELETE ON public.appraisals
FOR EACH ROW EXECUTE FUNCTION public.appraisals_sync_state();

-- Backfill existing appraisals.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT employee_id FROM public.appraisals LOOP
    PERFORM public.recompute_employee_appraisal_state(r.employee_id);
  END LOOP;
END $$;