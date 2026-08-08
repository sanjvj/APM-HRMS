
-- Cycle states (kept distinct so leave / breathing / unapproved never mix)
CREATE TYPE nr_cycle_state AS ENUM (
  'ELIGIBLE',         -- crossed 180/300, not yet on leave
  'ENTITLEMENT_LEAVE',-- currently on entitlement leave window
  'BREATHING',        -- past planned end, within breathing grace
  'RETURNED',         -- back within breathing
  'UNAPPROVED',       -- past breathing, no return
  'ABSCONDED'         -- declared abscond → bonuses cancelled
);

CREATE TYPE nr_bonus_status AS ENUM ('PENDING', 'PAID', 'CANCELLED');

CREATE TABLE public.nr_leave_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  tier integer NOT NULL CHECK (tier IN (180, 300)),
  eligibility_date date NOT NULL,                  -- date employee crossed the tier
  entitlement_days integer NOT NULL,               -- 26 or 52 (from config)
  breathing_days integer NOT NULL,                 -- 5 or 8 (from config)
  leave_start_date date,                           -- planned/actual leave start
  leave_end_date date,                             -- planned end of entitlement leave
  expected_return_date date,                       -- leave_end + breathing
  actual_return_date date,                         -- when they actually returned
  breathing_used integer NOT NULL DEFAULT 0,       -- days of breathing consumed
  state nr_cycle_state NOT NULL DEFAULT 'ELIGIBLE',
  appraisal_delayed boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE INDEX idx_nr_cycles_employee ON public.nr_leave_cycles(employee_id);
CREATE UNIQUE INDEX uq_nr_cycle_emp_tier ON public.nr_leave_cycles(employee_id, tier);

ALTER TABLE public.nr_leave_cycles ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER set_nr_leave_cycles_updated_at
BEFORE UPDATE ON public.nr_leave_cycles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "admin all nr cycles" ON public.nr_leave_cycles
FOR ALL TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]))
WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read nr cycles" ON public.nr_leave_cycles
FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role, 'VIEW_ONLY_EXEC'::app_role]));

CREATE POLICY "self read nr cycles" ON public.nr_leave_cycles
FOR SELECT TO authenticated
USING (employee_id = current_employee_id());

CREATE POLICY "mgr read nr cycles" ON public.nr_leave_cycles
FOR SELECT TO authenticated
USING (manages_employee_recursive(auth.uid(), employee_id));

-- Return bonuses
CREATE TABLE public.nr_return_bonuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES public.nr_leave_cycles(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  milestone_days integer NOT NULL,        -- 30 or 60 (days after actual return)
  bonus_days integer NOT NULL,            -- usually 6
  due_date date NOT NULL,                 -- actual_return_date + milestone
  status nr_bonus_status NOT NULL DEFAULT 'PENDING',
  paid_at timestamptz,
  cancelled_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_nr_bonuses_employee ON public.nr_return_bonuses(employee_id);
CREATE INDEX idx_nr_bonuses_status ON public.nr_return_bonuses(status);

ALTER TABLE public.nr_return_bonuses ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER set_nr_return_bonuses_updated_at
BEFORE UPDATE ON public.nr_return_bonuses
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "admin all nr bonuses" ON public.nr_return_bonuses
FOR ALL TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]))
WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read nr bonuses" ON public.nr_return_bonuses
FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role, 'VIEW_ONLY_EXEC'::app_role]));

CREATE POLICY "self read nr bonuses" ON public.nr_return_bonuses
FOR SELECT TO authenticated
USING (employee_id = current_employee_id());

CREATE POLICY "mgr read nr bonuses" ON public.nr_return_bonuses
FOR SELECT TO authenticated
USING (manages_employee_recursive(auth.uid(), employee_id));

-- Config (idempotent)
INSERT INTO public.system_config (scope, key, value, description, is_active) VALUES
  ('GLOBAL', 'leave.nr_breathing_180_days', to_jsonb(5), 'Breathing grace after 180-day entitlement leave', true),
  ('GLOBAL', 'leave.nr_breathing_300_days', to_jsonb(8), 'Breathing grace after 300-day entitlement leave', true),
  ('GLOBAL', 'leave.nr_bonus_days', to_jsonb(6), 'Salary days awarded per return bonus', true),
  ('GLOBAL', 'leave.nr_bonus_milestones_180', '[30]'::jsonb, 'Day-offsets after return for 180 tier bonuses', true),
  ('GLOBAL', 'leave.nr_bonus_milestones_300', '[30, 60]'::jsonb, 'Day-offsets after return for 300 tier bonuses', true),
  ('GLOBAL', 'leave.nr_working_days_lookback', to_jsonb(540), 'Days to look back when counting worked days for NR eligibility', true)
ON CONFLICT DO NOTHING;
