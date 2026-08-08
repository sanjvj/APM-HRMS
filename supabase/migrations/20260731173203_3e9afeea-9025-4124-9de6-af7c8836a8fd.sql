-- 1. Departments
INSERT INTO public.business_functions (name, code)
SELECT 'IT', 'IT' WHERE NOT EXISTS (SELECT 1 FROM public.business_functions WHERE name = 'IT');
UPDATE public.business_functions SET name = 'Accounts and Finance' WHERE name = 'Finance';
DELETE FROM public.business_functions WHERE name = 'test';

-- 2. Task columns
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES public.business_functions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS tasks_department_id_idx ON public.tasks(department_id);

-- 3. Widen statuses
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_status_chk;
UPDATE public.tasks SET status = 'COMPLETED' WHERE status = 'DONE';
UPDATE public.tasks SET status = 'ON_HOLD' WHERE status = 'BLOCKED';
UPDATE public.tasks SET status = 'DROPPED' WHERE status = 'CANCELLED';
ALTER TABLE public.tasks ADD CONSTRAINT tasks_status_chk CHECK (status = ANY (ARRAY[
  'TODO','SCHEDULED','IN_PROGRESS','ON_HOLD','IN_REVIEW','RE_WORK','DROPPED','COMPLETED'
]));

-- 4. Notify assignee
CREATE OR REPLACE FUNCTION public.notify_task_assignee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid;
  _project text;
  _link text;
BEGIN
  IF NEW.assigned_to IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN
    RETURN NEW;
  END IF;

  SELECT e.user_id INTO _uid FROM public.employees e WHERE e.id = NEW.assigned_to;
  IF _uid IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT p.title INTO _project FROM public.projects p WHERE p.id = NEW.project_id;
  _link := CASE WHEN NEW.project_id IS NULL THEN '/projects' ELSE '/projects/' || NEW.project_id::text END;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, link)
  VALUES (
    _uid,
    'TASK',
    'New task assigned',
    COALESCE(NEW.title, 'Task') || COALESCE(' — ' || _project, ''),
    _link
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tasks_notify_assignee ON public.tasks;
CREATE TRIGGER tasks_notify_assignee
AFTER INSERT OR UPDATE OF assigned_to ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.notify_task_assignee();

-- 5. Access: task assignees can read their project
DROP POLICY IF EXISTS projects_task_participant_read ON public.projects;
CREATE POLICY projects_task_participant_read ON public.projects
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.tasks t
  WHERE t.project_id = projects.id
    AND t.assigned_to = public.current_employee_id()
));

-- 6. Access: project creator manages tasks in their project
DROP POLICY IF EXISTS tasks_project_owner_all ON public.tasks;
CREATE POLICY tasks_project_owner_all ON public.tasks
FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.projects p
  WHERE p.id = tasks.project_id
    AND p.created_by = public.current_employee_id()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.projects p
  WHERE p.id = tasks.project_id
    AND p.created_by = public.current_employee_id()
));