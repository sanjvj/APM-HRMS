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
begin
  if new.assigned_to is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.assigned_to is not distinct from new.assigned_to then
    return new;
  end if;

  select p.title into v_project from public.projects p where p.id = new.project_id;
  select bf.name into v_dept from public.business_functions bf where bf.id = new.department_id;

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

  -- direct assignee
  select e.user_id into v_user from public.employees e where e.id = new.assigned_to;
  if v_user is not null then
    insert into public.notifications (recipient_user_id, category, title, body, link)
    values (v_user, 'task_assigned', 'You have been assigned a task.',
            new.title || coalesce(' · ' || v_project, ''), v_link);
  end if;

  -- walk the reporting chain upward
  v_cur := new.assigned_to;
  loop
    v_depth := v_depth + 1;
    exit when v_depth > 10;
    select e.reporting_manager_id into v_next from public.employees e where e.id = v_cur;
    exit when v_next is null or v_next = new.assigned_to;

    select e.user_id into v_user from public.employees e where e.id = v_next;
    if v_user is not null then
      insert into public.notifications (recipient_user_id, category, title, body, link)
      values (v_user, 'task_assigned', 'Your teammate has been assigned a task.',
              new.title || coalesce(' · ' || v_project, ''), v_link);
    end if;
    v_cur := v_next;
  end loop;

  return new;
end;
$function$;

UPDATE public.notifications
SET link = replace(link, '/projects/', '/project/')
WHERE link ~ '^/projects/[0-9a-fA-F-]{36}';

CREATE OR REPLACE FUNCTION public.manages_task_assignee_in_project(_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.tasks t
    JOIN public.get_all_subordinates(public.current_employee_id()) sub
      ON sub.employee_id = t.assigned_to
    WHERE t.project_id = _project_id
  );
$function$;

REVOKE ALL ON FUNCTION public.manages_task_assignee_in_project(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.manages_task_assignee_in_project(uuid) TO authenticated;

DROP POLICY IF EXISTS projects_manager_chain_read ON public.projects;
CREATE POLICY projects_manager_chain_read ON public.projects
  FOR SELECT TO authenticated
  USING (public.manages_task_assignee_in_project(id));