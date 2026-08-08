DROP POLICY IF EXISTS projects_admin_all ON public.projects;
DROP POLICY IF EXISTS projects_manager_scope ON public.projects;
DROP POLICY IF EXISTS projects_assignee_read ON public.projects;

CREATE POLICY projects_admin_all ON public.projects
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['MD'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['MD'::app_role]));

CREATE POLICY projects_creator_all ON public.projects
  FOR ALL TO authenticated
  USING (created_by = current_employee_id())
  WITH CHECK (created_by = current_employee_id());

CREATE POLICY projects_assignee_read ON public.projects
  FOR SELECT TO authenticated
  USING (assigned_to = current_employee_id());