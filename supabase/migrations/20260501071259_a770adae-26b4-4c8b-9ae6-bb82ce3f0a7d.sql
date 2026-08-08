-- 1) System config defaults for leave rules (only insert if missing)
INSERT INTO public.system_config (scope, key, value, description, is_active)
SELECT 'GLOBAL', k.key, k.value::jsonb, k.description, true
FROM (VALUES
  ('leave.max_past_days', '7', 'How many days in the past an employee may apply for leave'),
  ('leave.default_annual_quota', '12', 'Fallback annual quota per leave_type when no leave_balance row exists'),
  ('leave.nr_tier_180_days', '26', 'Eligible leave days for NR employees with 180+ days of tenure'),
  ('leave.nr_tier_300_days', '52', 'Eligible leave days for NR employees with 300+ days of tenure')
) AS k(key, value, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_config sc
  WHERE sc.scope = 'GLOBAL' AND sc.key = k.key
);

-- 2) Dropdown options for leave_type (config-driven, no hardcoding in UI)
INSERT INTO public.system_config (scope, key, value, description, is_active)
SELECT 'GLOBAL', 'enum_options.leave_type',
  '[
    {"value":"CASUAL","label":"Casual","sort":1},
    {"value":"SICK","label":"Sick","sort":2},
    {"value":"EARNED","label":"Earned / Privilege","sort":3},
    {"value":"COMP_OFF","label":"Comp off","sort":4},
    {"value":"UNPAID","label":"Unpaid (LOP)","sort":5},
    {"value":"MATERNITY","label":"Maternity","sort":6},
    {"value":"PATERNITY","label":"Paternity","sort":7},
    {"value":"OTHER","label":"Other","sort":8}
  ]'::jsonb,
  'Selectable leave types for the apply-leave form',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_config
  WHERE scope = 'GLOBAL' AND key = 'enum_options.leave_type'
);

-- 3) role_permissions for the new "leaves" module
INSERT INTO public.role_permissions (role, module_name, permissions)
SELECT v.role::app_role, 'leaves', v.perms::jsonb
FROM (VALUES
  ('SUPER_ADMIN',    '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'),
  ('FULL_ADMIN',     '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'),
  ('VIEW_ONLY_EXEC', '{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'),
  ('MANAGER',        '{"view":true,"create":true,"edit":false,"delete":false,"approve":true}'),
  ('EMPLOYEE',       '{"view":true,"create":true,"edit":false,"delete":false,"approve":false}')
) AS v(role, perms)
WHERE NOT EXISTS (
  SELECT 1 FROM public.role_permissions rp
  WHERE rp.module_name = 'leaves' AND rp.role::text = v.role
);

-- 4) Helper RPC used by leave-admin edge function to flip ABSENT → LEAVE
-- when a leave is approved. Runs as SECURITY DEFINER so the edge function
-- doesn't need to bypass RLS itself.
CREATE OR REPLACE FUNCTION public.mark_leave_attendance(
  _employee_id uuid,
  _start_date date,
  _end_date date
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  d date;
  affected int := 0;
  rc int;
BEGIN
  IF _employee_id IS NULL OR _start_date IS NULL OR _end_date IS NULL THEN
    RAISE EXCEPTION 'employee_id, start_date and end_date are required';
  END IF;
  IF _end_date < _start_date THEN
    RAISE EXCEPTION 'end_date must be on or after start_date';
  END IF;

  d := _start_date;
  WHILE d <= _end_date LOOP
    -- Upsert a LEAVE row for this date. Overwrites ABSENT/HALF_DAY/etc.
    INSERT INTO public.attendance_logs (employee_id, log_date, status, source, notes)
    VALUES (_employee_id, d, 'LEAVE', 'MANUAL', 'Auto-marked from approved leave')
    ON CONFLICT (employee_id, log_date) DO UPDATE
      SET status = 'LEAVE',
          source = 'MANUAL',
          notes  = COALESCE(EXCLUDED.notes, public.attendance_logs.notes),
          updated_at = now();
    GET DIAGNOSTICS rc = ROW_COUNT;
    affected := affected + rc;
    d := d + 1;
  END LOOP;

  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_leave_attendance(uuid, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_leave_attendance(uuid, date, date) TO authenticated, service_role;