
DO $$ BEGIN
  CREATE TYPE public.disciplinary_level AS ENUM ('L1','L2','L3');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.disciplinary_logs
  ADD COLUMN IF NOT EXISTS level public.disciplinary_level,
  ADD COLUMN IF NOT EXISTS fine_paise bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.score_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  period_year int NOT NULL,
  period_month int NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  event_type text NOT NULL,
  points numeric(8,2) NOT NULL DEFAULT 0,
  source_table text,
  source_id uuid,
  occurred_on date NOT NULL DEFAULT CURRENT_DATE,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_score_events_emp_period ON public.score_events(employee_id, period_year, period_month);
CREATE UNIQUE INDEX IF NOT EXISTS uq_score_events_dedupe
  ON public.score_events(employee_id, event_type, COALESCE(source_table,''), COALESCE(source_id,'00000000-0000-0000-0000-000000000000'::uuid), occurred_on);

ALTER TABLE public.score_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "self read score events" ON public.score_events FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read score events" ON public.score_events FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "exec read score events" ON public.score_events FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
CREATE POLICY "admin all score events" ON public.score_events FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE TABLE IF NOT EXISTS public.appreciations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'APPRECIATION',
  points numeric(8,2) NOT NULL,
  reason text NOT NULL,
  nominator_id uuid REFERENCES public.employees(id),
  approver1_user_id uuid,
  approver2_user_id uuid,
  approver1_at timestamptz,
  approver2_at timestamptz,
  status public.request_status NOT NULL DEFAULT 'PENDING',
  rejected_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id)
);
CREATE INDEX IF NOT EXISTS idx_appreciations_emp ON public.appreciations(employee_id);
ALTER TABLE public.appreciations ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_appreciations_updated BEFORE UPDATE ON public.appreciations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "self read appreciations" ON public.appreciations FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR nominator_id = public.current_employee_id());
CREATE POLICY "mgr read appreciations" ON public.appreciations FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "exec read appreciations" ON public.appreciations FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
CREATE POLICY "admin all appreciations" ON public.appreciations FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE TABLE IF NOT EXISTS public.score_streaks (
  employee_id uuid PRIMARY KEY REFERENCES public.employees(id) ON DELETE CASCADE,
  current_streak int NOT NULL DEFAULT 0,
  last_present_date date,
  highest_milestone int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.score_streaks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "self read streak" ON public.score_streaks FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read streak" ON public.score_streaks FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "exec read streak" ON public.score_streaks FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
CREATE POLICY "admin all streak" ON public.score_streaks FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

INSERT INTO public.system_config (scope, key, value, description, is_active) VALUES
  ('GLOBAL','leaderboard.points.full_attendance', to_jsonb(50),  'Points for a full-attendance month', true),
  ('GLOBAL','leaderboard.points.zero_warnings',   to_jsonb(30),  'Points when employee has zero disciplinary warnings in month', true),
  ('GLOBAL','leaderboard.points.appreciation',    to_jsonb(75),  'Default points per approved appreciation', true),
  ('GLOBAL','leaderboard.points.saved_loss',      to_jsonb(100), 'Default points for a saved-loss appreciation', true),
  ('GLOBAL','leaderboard.points.streak_30',       to_jsonb(50),  'Bonus at 30-day attendance streak', true),
  ('GLOBAL','leaderboard.points.streak_60',       to_jsonb(150), 'Bonus at 60-day attendance streak', true),
  ('GLOBAL','leaderboard.points.streak_90',       to_jsonb(300), 'Bonus at 90-day attendance streak', true),
  ('GLOBAL','leaderboard.points.l1',              to_jsonb(-50), 'Penalty for an L1 disciplinary log', true),
  ('GLOBAL','leaderboard.points.l2',              to_jsonb(-150),'Penalty for an L2 disciplinary log', true),
  ('GLOBAL','leaderboard.points.l3',              to_jsonb(-400),'Penalty for an L3 disciplinary log', true),
  ('GLOBAL','leaderboard.points.short_work_per_day', to_jsonb(-20), 'Per-day penalty for 4th+ short-work day', true),
  ('GLOBAL','disciplinary.fine.l1_paise',         to_jsonb(0),     'Fine in paise for an L1 log', true),
  ('GLOBAL','disciplinary.fine.l2_paise',         to_jsonb(50000), 'Fine in paise for an L2 log (default 500 rupees)', true),
  ('GLOBAL','disciplinary.fine.l3_paise',         to_jsonb(0),     'Fine in paise for an L3 log', true)
ON CONFLICT (key, scope, scope_id) DO NOTHING;

INSERT INTO public.role_permissions (role, module_name, permissions) VALUES
  ('SUPER_ADMIN','leaderboard', '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('FULL_ADMIN', 'leaderboard', '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('VIEW_ONLY_EXEC','leaderboard', '{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('MANAGER',   'leaderboard', '{"view":true,"create":true,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('EMPLOYEE',  'leaderboard', '{"view":true,"create":true,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('SUPER_ADMIN','disciplinary', '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('FULL_ADMIN', 'disciplinary', '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('VIEW_ONLY_EXEC','disciplinary', '{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('MANAGER',   'disciplinary', '{"view":true,"create":true,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('EMPLOYEE',  'disciplinary', '{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'::jsonb)
ON CONFLICT (role, module_name) DO NOTHING;
