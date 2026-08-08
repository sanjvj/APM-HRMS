-- 1) Team ids (self + all descendants through reporting_manager_id)
CREATE OR REPLACE FUNCTION public.my_team_employee_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH RECURSIVE me AS (
    SELECT public.current_employee_id() AS id
  ), tree AS (
    SELECT e.id, 1 AS depth
    FROM public.employees e
    JOIN me ON me.id = e.id
    UNION ALL
    SELECT c.id, t.depth + 1
    FROM public.employees c
    JOIN tree t ON c.reporting_manager_id = t.id
    WHERE t.depth < 10
  )
  SELECT DISTINCT id FROM tree WHERE id IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.my_team_employee_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_team_employee_ids() TO authenticated;

-- 2) Scope task attachment reads to people involved with the project
DROP POLICY IF EXISTS task_files_read ON storage.objects;
CREATE POLICY task_files_read ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'task-files'
  AND (
    owner = auth.uid()
    OR public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role])
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id::text = split_part(storage.objects.name, '/', 1)
        AND (
          p.created_by = public.current_employee_id()
          OR p.assigned_to = public.current_employee_id()
          OR public.manages_task_assignee_in_project(p.id)
          OR EXISTS (
            SELECT 1 FROM public.tasks t
            WHERE t.project_id = p.id
              AND t.assigned_to = public.current_employee_id()
          )
        )
    )
  )
);