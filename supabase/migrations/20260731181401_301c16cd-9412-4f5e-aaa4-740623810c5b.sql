CREATE OR REPLACE FUNCTION public.is_project_creator(_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _project_id AND p.created_by = public.current_employee_id());
$$;
REVOKE ALL ON FUNCTION public.is_project_creator(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_project_creator(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.has_task_in_project(_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.tasks t WHERE t.project_id = _project_id AND t.assigned_to = public.current_employee_id());
$$;
REVOKE ALL ON FUNCTION public.has_task_in_project(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_task_in_project(uuid) TO authenticated;

DROP POLICY IF EXISTS projects_task_participant_read ON public.projects;
CREATE POLICY projects_task_participant_read ON public.projects FOR SELECT TO authenticated
  USING (public.has_task_in_project(id));

DROP POLICY IF EXISTS tasks_project_owner_all ON public.tasks;
CREATE POLICY tasks_project_owner_all ON public.tasks FOR ALL TO authenticated
  USING (public.is_project_creator(project_id))
  WITH CHECK (public.is_project_creator(project_id));