
-- Late permissions table
CREATE TABLE public.late_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  log_date date NOT NULL,
  late_minutes integer NOT NULL,
  status request_status NOT NULL DEFAULT 'PENDING',
  compensated boolean NOT NULL DEFAULT false,
  compensated_on date,
  approver_id uuid,
  approver_comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  UNIQUE (employee_id, log_date)
);

ALTER TABLE public.late_permissions ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER set_late_permissions_updated_at
BEFORE UPDATE ON public.late_permissions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "admin all late perm" ON public.late_permissions
FOR ALL TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]))
WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read late perm" ON public.late_permissions
FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role, 'VIEW_ONLY_EXEC'::app_role]));

CREATE POLICY "self read late perm" ON public.late_permissions
FOR SELECT TO authenticated
USING (employee_id = current_employee_id());

CREATE POLICY "self update compensated" ON public.late_permissions
FOR UPDATE TO authenticated
USING (employee_id = current_employee_id())
WITH CHECK (employee_id = current_employee_id());

CREATE POLICY "mgr read late perm" ON public.late_permissions
FOR SELECT TO authenticated
USING (manages_employee_recursive(auth.uid(), employee_id));

CREATE POLICY "mgr update late perm" ON public.late_permissions
FOR UPDATE TO authenticated
USING (manages_employee_recursive(auth.uid(), employee_id))
WITH CHECK (manages_employee_recursive(auth.uid(), employee_id));

-- Per-employee per-month fine/short-work state
CREATE TABLE public.attendance_fine_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  period_year integer NOT NULL,
  period_month integer NOT NULL,
  late_count integer NOT NULL DEFAULT 0,
  current_fine_level integer NOT NULL DEFAULT 0,
  total_fine_paise bigint NOT NULL DEFAULT 0,
  short_work_count integer NOT NULL DEFAULT 0,
  last_computed_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, period_year, period_month)
);

ALTER TABLE public.attendance_fine_state ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER set_attendance_fine_state_updated_at
BEFORE UPDATE ON public.attendance_fine_state
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "admin all fine state" ON public.attendance_fine_state
FOR ALL TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]))
WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read fine state" ON public.attendance_fine_state
FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role, 'VIEW_ONLY_EXEC'::app_role]));

CREATE POLICY "self read fine state" ON public.attendance_fine_state
FOR SELECT TO authenticated
USING (employee_id = current_employee_id());

CREATE POLICY "mgr read fine state" ON public.attendance_fine_state
FOR SELECT TO authenticated
USING (manages_employee_recursive(auth.uid(), employee_id));

-- Seed default config rows (idempotent)
INSERT INTO public.system_config (scope, key, value, description, is_active)
VALUES
  ('GLOBAL', 'attendance.fine_base_paise', to_jsonb(2000), 'Base late fine in paise (₹20)', true),
  ('GLOBAL', 'attendance.fine_cap_paise', to_jsonb(50000), 'Monthly per-employee fine cap in paise (₹500)', true),
  ('GLOBAL', 'attendance.fine_max_level', to_jsonb(4), 'Max doubling steps (20→40→80→160→320)', true),
  ('GLOBAL', 'attendance.short_work_buffer', to_jsonb(3), 'Free short-work occurrences per month before penalty', true),
  ('GLOBAL', 'attendance.short_work_penalty_points', to_jsonb(20), 'Leaderboard points deducted per short-work after buffer', true),
  ('GLOBAL', 'attendance.permission_min_minutes', to_jsonb(30), 'Late minutes lower bound to auto-create a permission', true),
  ('GLOBAL', 'attendance.permission_max_minutes', to_jsonb(120), 'Late minutes upper bound to auto-create a permission', true),
  ('GLOBAL', 'attendance.monthly_level_decay', to_jsonb(2), 'Steps to reduce fine level on month rollover', true)
ON CONFLICT DO NOTHING;
