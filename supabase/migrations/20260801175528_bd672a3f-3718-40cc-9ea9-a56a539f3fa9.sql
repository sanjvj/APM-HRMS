DROP POLICY IF EXISTS goals_manager_scope ON public.goals;
CREATE POLICY goals_manager_scope ON public.goals
  AS PERMISSIVE FOR ALL TO authenticated
  USING (
    has_any_role(auth.uid(), ARRAY['MANAGER'::app_role,'LEADER'::app_role])
    AND (
      created_by = current_employee_id()
      OR assigned_to = current_employee_id()
      OR (assigned_to IS NOT NULL AND manages_employee_recursive(auth.uid(), assigned_to))
    )
  )
  WITH CHECK (
    has_any_role(auth.uid(), ARRAY['MANAGER'::app_role,'LEADER'::app_role])
    AND (
      assigned_to = current_employee_id()
      OR (assigned_to IS NOT NULL AND manages_employee_recursive(auth.uid(), assigned_to))
    )
    AND (created_by IS NULL OR created_by = current_employee_id())
  );

DROP POLICY IF EXISTS tasks_manager_scope ON public.tasks;
CREATE POLICY tasks_manager_scope ON public.tasks
  AS PERMISSIVE FOR ALL TO authenticated
  USING (
    has_any_role(auth.uid(), ARRAY['MANAGER'::app_role,'LEADER'::app_role])
    AND (
      created_by = current_employee_id()
      OR assigned_to = current_employee_id()
      OR (assigned_to IS NOT NULL AND manages_employee_recursive(auth.uid(), assigned_to))
    )
  )
  WITH CHECK (
    has_any_role(auth.uid(), ARRAY['MANAGER'::app_role,'LEADER'::app_role])
    AND (
      assigned_to IS NULL
      OR assigned_to = current_employee_id()
      OR manages_employee_recursive(auth.uid(), assigned_to)
    )
    AND (created_by IS NULL OR created_by = current_employee_id())
  );

DROP POLICY IF EXISTS "public score events readable" ON public.score_events;

REVOKE EXECUTE ON FUNCTION public.get_all_subordinates(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.min_tier_for_user(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.worked_days_in_month(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.weekoff_balance(uuid, integer, integer) FROM PUBLIC, anon, authenticated;