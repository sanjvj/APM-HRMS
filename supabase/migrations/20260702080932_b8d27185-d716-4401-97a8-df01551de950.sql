
-- =========================
-- PROJECTS
-- =========================
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'PLANNING',
  priority text NOT NULL DEFAULT 'MEDIUM',
  start_date date,
  due_date date,
  assigned_to uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT projects_status_chk CHECK (status IN ('PLANNING','ACTIVE','ON_HOLD','COMPLETED','CANCELLED')),
  CONSTRAINT projects_priority_chk CHECK (priority IN ('LOW','MEDIUM','HIGH','CRITICAL'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "projects_admin_all" ON public.projects FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "projects_manager_scope" ON public.projects FOR ALL TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MANAGER','LEADER']::app_role[])
    AND (
      created_by = public.current_employee_id()
      OR assigned_to = public.current_employee_id()
      OR (assigned_to IS NOT NULL AND public.manages_employee_recursive(auth.uid(), assigned_to))
    )
  )
  WITH CHECK (
    public.has_any_role(auth.uid(), ARRAY['MANAGER','LEADER']::app_role[])
  );

CREATE POLICY "projects_assignee_read" ON public.projects FOR SELECT TO authenticated
  USING (assigned_to = public.current_employee_id() OR created_by = public.current_employee_id());

CREATE POLICY "projects_assignee_update" ON public.projects FOR UPDATE TO authenticated
  USING (assigned_to = public.current_employee_id())
  WITH CHECK (assigned_to = public.current_employee_id());

CREATE TRIGGER projects_set_updated_at BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX projects_status_idx ON public.projects(status);
CREATE INDEX projects_assigned_to_idx ON public.projects(assigned_to);
CREATE INDEX projects_due_date_idx ON public.projects(due_date);

-- =========================
-- TASKS
-- =========================
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'TODO',
  priority text NOT NULL DEFAULT 'MEDIUM',
  start_date date,
  due_date date,
  assigned_to uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tasks_status_chk CHECK (status IN ('TODO','IN_PROGRESS','BLOCKED','DONE','CANCELLED')),
  CONSTRAINT tasks_priority_chk CHECK (priority IN ('LOW','MEDIUM','HIGH','CRITICAL'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tasks_admin_all" ON public.tasks FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "tasks_manager_scope" ON public.tasks FOR ALL TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MANAGER','LEADER']::app_role[])
    AND (
      created_by = public.current_employee_id()
      OR assigned_to = public.current_employee_id()
      OR (assigned_to IS NOT NULL AND public.manages_employee_recursive(auth.uid(), assigned_to))
    )
  )
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MANAGER','LEADER']::app_role[]));

CREATE POLICY "tasks_assignee_read" ON public.tasks FOR SELECT TO authenticated
  USING (assigned_to = public.current_employee_id() OR created_by = public.current_employee_id());

CREATE POLICY "tasks_assignee_update" ON public.tasks FOR UPDATE TO authenticated
  USING (assigned_to = public.current_employee_id())
  WITH CHECK (assigned_to = public.current_employee_id());

CREATE TRIGGER tasks_set_updated_at BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX tasks_project_id_idx ON public.tasks(project_id);
CREATE INDEX tasks_status_idx ON public.tasks(status);
CREATE INDEX tasks_assigned_to_idx ON public.tasks(assigned_to);
CREATE INDEX tasks_due_date_idx ON public.tasks(due_date);

-- =========================
-- GOALS
-- =========================
CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'DRAFT',
  priority text NOT NULL DEFAULT 'MEDIUM',
  start_date date,
  due_date date,
  progress_pct int NOT NULL DEFAULT 0,
  assigned_to uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT goals_status_chk CHECK (status IN ('DRAFT','ACTIVE','AT_RISK','ACHIEVED','MISSED')),
  CONSTRAINT goals_priority_chk CHECK (priority IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  CONSTRAINT goals_progress_chk CHECK (progress_pct >= 0 AND progress_pct <= 100)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.goals TO authenticated;
GRANT ALL ON public.goals TO service_role;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "goals_admin_all" ON public.goals FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "goals_manager_scope" ON public.goals FOR ALL TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MANAGER','LEADER']::app_role[])
    AND (
      created_by = public.current_employee_id()
      OR assigned_to = public.current_employee_id()
      OR (assigned_to IS NOT NULL AND public.manages_employee_recursive(auth.uid(), assigned_to))
    )
  )
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MANAGER','LEADER']::app_role[]));

CREATE POLICY "goals_assignee_read" ON public.goals FOR SELECT TO authenticated
  USING (assigned_to = public.current_employee_id() OR created_by = public.current_employee_id());

CREATE POLICY "goals_assignee_update" ON public.goals FOR UPDATE TO authenticated
  USING (assigned_to = public.current_employee_id())
  WITH CHECK (assigned_to = public.current_employee_id());

CREATE TRIGGER goals_set_updated_at BEFORE UPDATE ON public.goals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX goals_status_idx ON public.goals(status);
CREATE INDEX goals_assigned_to_idx ON public.goals(assigned_to);
CREATE INDEX goals_due_date_idx ON public.goals(due_date);
