
DO $$ BEGIN
  CREATE TYPE public.observation_status AS ENUM ('NONE','UNDER_OBSERVATION','HIGH_RISK');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS observation_status public.observation_status NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS observation_until date;

ALTER TABLE public.attendance_fine_state
  ADD COLUMN IF NOT EXISTS half_day_lop_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS full_day_lop_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS permission_uncomp_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.employee_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  badge_code text NOT NULL CHECK (badge_code IN ('RISING_STAR','GOLD_STAR')),
  earned_at timestamptz NOT NULL DEFAULT now(),
  lost_at timestamptz,
  count integer NOT NULL DEFAULT 1,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, badge_code, earned_at)
);

GRANT SELECT ON public.employee_badges TO authenticated;
GRANT ALL ON public.employee_badges TO service_role;

ALTER TABLE public.employee_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin write badges" ON public.employee_badges
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read badges" ON public.employee_badges
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));

CREATE POLICY "mgr read badges" ON public.employee_badges
  FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

CREATE POLICY "self read badges" ON public.employee_badges
  FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

CREATE TRIGGER trg_employee_badges_updated
  BEFORE UPDATE ON public.employee_badges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_employee_badges_emp ON public.employee_badges(employee_id, badge_code);

CREATE OR REPLACE FUNCTION public.apply_observation_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cooldown_days int := 0;
  new_status public.observation_status := 'NONE';
BEGIN
  IF NEW.is_deleted THEN RETURN NEW; END IF;
  IF NEW.level = 'L2' THEN
    cooldown_days := 60; new_status := 'UNDER_OBSERVATION';
  ELSIF NEW.level = 'L3' THEN
    cooldown_days := 90; new_status := 'HIGH_RISK';
  ELSE
    RETURN NEW;
  END IF;

  UPDATE public.employees
    SET observation_status = new_status,
        observation_until  = GREATEST(COALESCE(observation_until, CURRENT_DATE), CURRENT_DATE + cooldown_days)
    WHERE id = NEW.employee_id;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_disc_observation ON public.disciplinary_logs;
CREATE TRIGGER trg_disc_observation
  AFTER INSERT OR UPDATE ON public.disciplinary_logs
  FOR EACH ROW EXECUTE FUNCTION public.apply_observation_status();

-- Seed system_config defaults (idempotent against the partial unique index on GLOBAL scope)
INSERT INTO public.system_config (scope, key, value, is_active, description)
SELECT * FROM (VALUES
  ('GLOBAL'::config_scope,'attendance.late_threshold_minutes', to_jsonb(7), true, 'Grace minutes before LATE is marked'),
  ('GLOBAL','attendance.fine_max_level', to_jsonb(5), true, 'Late-fine ladder steps (20,40,80,160,320)'),
  ('GLOBAL','attendance.monthly_level_decay', to_jsonb(2), true, 'Ladder steps reset at month rollover'),
  ('GLOBAL','attendance.half_day_lop_late_minutes', to_jsonb(120), true, 'Late minutes that auto-mark Half Day LOP'),
  ('GLOBAL','attendance.full_day_lop_late_minutes', to_jsonb(300), true, 'Late minutes that auto-mark Full Day LOP'),
  ('GLOBAL','attendance.permission_max_minutes_per_day', to_jsonb(120), true, 'Permission minutes over this = auto half-day leave'),
  ('GLOBAL','attendance.lwi_fine_paise', to_jsonb(20000), true, 'Fine for Leave Without Information (paise)'),
  ('GLOBAL','leaderboard.points.late_no_fine', to_jsonb(-5), true, 'Points per LATE day (no fine band)'),
  ('GLOBAL','leaderboard.points.late_fine', to_jsonb(-10), true, 'Points per LATE day with fine'),
  ('GLOBAL','leaderboard.points.half_day_lop', to_jsonb(-25), true, 'Points per Half Day LOP'),
  ('GLOBAL','leaderboard.points.full_day_lop', to_jsonb(-50), true, 'Points per Full Day LOP'),
  ('GLOBAL','leaderboard.points.permission_uncomp', to_jsonb(-25), true, 'Points per uncompensated permission'),
  ('GLOBAL','leaderboard.points.lwi', to_jsonb(-50), true, 'Points per LWI day'),
  ('GLOBAL','leaderboard.badge.rising_star_months', to_jsonb(3), true, 'Consecutive Top-10 months for Rising Star'),
  ('GLOBAL','leaderboard.badge.gold_star_per', to_jsonb(7), true, 'Referrals required per Gold Star')
) AS s(scope, key, value, is_active, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_config sc
  WHERE sc.scope = 'GLOBAL' AND sc.scope_id IS NULL AND sc.key = s.key
);
