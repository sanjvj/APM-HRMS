CREATE TABLE IF NOT EXISTS public.appraisal_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  hike_budget_pct_default numeric(5,2) NOT NULL DEFAULT 0,
  min_score_full_unlock numeric(5,2) NOT NULL DEFAULT 90,
  md_chairman_exempt boolean NOT NULL DEFAULT true,
  directive_banner text NOT NULL DEFAULT 'MD & Chairman are exempt from the increment template (profit, not salary).',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.appraisal_settings TO authenticated;
GRANT ALL ON public.appraisal_settings TO service_role;
ALTER TABLE public.appraisal_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings readable" ON public.appraisal_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "settings admin manage" ON public.appraisal_settings FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
INSERT INTO public.appraisal_settings (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.employee_appraisal_state (
  employee_id uuid PRIMARY KEY REFERENCES public.employees(id) ON DELETE CASCADE,
  overall_score numeric(5,2) NOT NULL DEFAULT 0,
  kra_score numeric(5,2) NOT NULL DEFAULT 0,
  skills_score numeric(5,2) NOT NULL DEFAULT 0,
  attitude_score numeric(5,2) NOT NULL DEFAULT 0,
  hike_budget_pct numeric(5,2),
  exempt_flag boolean NOT NULL DEFAULT false,
  exempt_reason text,
  last_computed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_appraisal_state TO authenticated;
GRANT ALL ON public.employee_appraisal_state TO service_role;
ALTER TABLE public.employee_appraisal_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "state read" ON public.employee_appraisal_state FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id()
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','MANAGER','LEADER']::app_role[]));
CREATE POLICY "state admin manage" ON public.employee_appraisal_state FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.appraisal_badges (
  code text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  unlock_rule text NOT NULL DEFAULT '',
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.appraisal_badges TO authenticated;
GRANT ALL ON public.appraisal_badges TO service_role;
ALTER TABLE public.appraisal_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "badges read" ON public.appraisal_badges FOR SELECT TO authenticated USING (true);
CREATE POLICY "badges admin manage" ON public.appraisal_badges FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

INSERT INTO public.appraisal_badges (code, name, unlock_rule, sort_order) VALUES
  ('FIRST_STEPS','First Steps','Complete your first appraisal cycle',1),
  ('CRAFT_MASTER','Craft Master','Skills pillar >= 90%',2),
  ('CLARITY_CHAMP','Clarity Champ','Communication metric >= 85%',3),
  ('CULTURE_STAR','Culture Star','Attitude pillar >= 85%',4),
  ('TRIPLE_CROWN','Triple Crown','All three pillars >= 80%',5),
  ('TOP_OF_CLASS','Top of Class','Rank #1 in your department',6),
  ('PUNCTUAL','Punctual','Punctuality metric >= 95%',7),
  ('RISING_STAR','Rising Star','+10% overall vs last cycle',8),
  ('SPOTLESS','Spotless','Zero disciplinary events in cycle',9),
  ('MAESTRO','Maestro','Reach Platinum tier',10),
  ('DIAMOND_ELITE','Diamond Elite','Overall score >= 95%',11),
  ('GOLD_STAR','Gold Star','Awarded manually by MD',12)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.employee_appraisal_badges (
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  badge_code text NOT NULL REFERENCES public.appraisal_badges(code) ON DELETE CASCADE,
  earned_at timestamptz NOT NULL DEFAULT now(),
  awarded_by uuid,
  PRIMARY KEY (employee_id, badge_code)
);
GRANT SELECT, INSERT, DELETE ON public.employee_appraisal_badges TO authenticated;
GRANT ALL ON public.employee_appraisal_badges TO service_role;
ALTER TABLE public.employee_appraisal_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "emp badges read" ON public.employee_appraisal_badges FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id()
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','MANAGER','LEADER']::app_role[]));
CREATE POLICY "emp badges admin manage" ON public.employee_appraisal_badges FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TRIGGER trg_appraisal_settings_uat BEFORE UPDATE ON public.appraisal_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_employee_appraisal_state_uat BEFORE UPDATE ON public.employee_appraisal_state
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_appraisal_badges_uat BEFORE UPDATE ON public.appraisal_badges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.fn_appraisal_increment_paise(
  _score numeric, _ctc_paise bigint, _budget_pct numeric, _min_full numeric
) RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN COALESCE(_score,0) <= 0 OR COALESCE(_ctc_paise,0) <= 0 OR COALESCE(_budget_pct,0) <= 0 THEN 0
    ELSE floor(
      _ctc_paise::numeric * (_budget_pct/100.0)
      * LEAST(1.0, _score / NULLIF(_min_full, 0))
    )::bigint
  END;
$$;
