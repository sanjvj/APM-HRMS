ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS parent_task_id uuid REFERENCES public.tasks(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_collaboration boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS tasks_parent_task_id_idx ON public.tasks(parent_task_id);

-- Helper: can the current user see the parent of a collaboration row?
CREATE OR REPLACE FUNCTION public.can_see_task(_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = _task_id
      AND (
        t.assigned_to = public.current_employee_id()
        OR t.created_by = public.current_employee_id()
        OR public.is_project_creator(t.project_id)
        OR (t.assigned_to IS NOT NULL AND public.manages_employee_recursive(auth.uid(), t.assigned_to))
      )
  )
$$;

REVOKE ALL ON FUNCTION public.can_see_task(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_task(uuid) TO authenticated;

DROP POLICY IF EXISTS tasks_collaboration_read ON public.tasks;
CREATE POLICY tasks_collaboration_read ON public.tasks
  FOR SELECT TO authenticated
  USING (parent_task_id IS NOT NULL AND public.can_see_task(parent_task_id));

CREATE OR REPLACE FUNCTION public.notify_task_assignee()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_project text;
  v_dept text;
  v_slug text;
  v_link text;
  v_cur uuid;
  v_next uuid;
  v_depth int := 0;
  v_user uuid;
  v_name text;
  v_title_self text;
  v_title_up text;
begin
  if new.assigned_to is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.assigned_to is not distinct from new.assigned_to then
    return new;
  end if;

  select p.title into v_project from public.projects p where p.id = new.project_id;
  select bf.name into v_dept from public.business_functions bf where bf.id = new.department_id;
  select trim(e.first_name || ' ' || coalesce(e.last_name,'')) into v_name
    from public.employees e where e.id = new.assigned_to;

  if new.is_collaboration then
    v_title_self := 'You have been asked to collaborate on a task.';
    v_title_up := coalesce(v_name, 'Your teammate') || ' has been asked to collaborate on a task.';
  else
    v_title_self := 'You have been assigned a task.';
    v_title_up := coalesce(v_name, 'Your teammate') || ' has been assigned a task.';
  end if;

  v_slug := regexp_replace(
              regexp_replace(lower(replace(coalesce(v_dept,''), '&', 'and')), '[^a-z0-9]+', '-', 'g'),
              '(^-|-$)', '', 'g');

  if new.project_id is not null and v_slug <> '' then
    v_link := '/project/' || new.project_id::text || '/' || v_slug || '?task=' || new.id::text;
  elsif new.project_id is not null then
    v_link := '/project/' || new.project_id::text || '?task=' || new.id::text;
  else
    v_link := '/projects/table';
  end if;

  select e.user_id into v_user from public.employees e where e.id = new.assigned_to;
  if v_user is not null then
    insert into public.notifications (recipient_user_id, category, title, body, link)
    values (v_user, 'task_assigned', v_title_self,
            new.title || coalesce(' · ' || v_project, ''), v_link);
  end if;

  v_cur := new.assigned_to;
  loop
    v_depth := v_depth + 1;
    exit when v_depth > 10;
    select e.reporting_manager_id into v_next from public.employees e where e.id = v_cur;
    exit when v_next is null or v_next = new.assigned_to;

    select e.user_id into v_user from public.employees e where e.id = v_next;
    if v_user is not null then
      insert into public.notifications (recipient_user_id, category, title, body, link)
      values (v_user, 'task_assigned', v_title_up,
              new.title || coalesce(' · ' || v_project, ''), v_link);
    end if;
    v_cur := v_next;
  end loop;

  return new;
end;
$function$;