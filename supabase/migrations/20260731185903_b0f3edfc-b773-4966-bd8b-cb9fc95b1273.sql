create or replace function public.notify_task_assignee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_project text;
  v_dept text;
  v_slug text;
  v_link text;
begin
  if new.assigned_to is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.assigned_to is not distinct from new.assigned_to then
    return new;
  end if;

  select e.user_id into v_user from public.employees e where e.id = new.assigned_to;
  if v_user is null then
    return new;
  end if;

  select p.title into v_project from public.projects p where p.id = new.project_id;
  select bf.name into v_dept from public.business_functions bf where bf.id = new.department_id;

  v_slug := regexp_replace(
              regexp_replace(lower(replace(coalesce(v_dept,''), '&', 'and')), '[^a-z0-9]+', '-', 'g'),
              '(^-|-$)', '', 'g');

  if new.project_id is not null and v_slug <> '' then
    v_link := '/project/' || new.project_id::text || '/' || v_slug;
  elsif new.project_id is not null then
    v_link := '/project/' || new.project_id::text;
  else
    v_link := '/projects/table';
  end if;

  insert into public.notifications (recipient_user_id, category, title, body, link)
  values (
    v_user,
    'task_assigned',
    'New task assigned',
    new.title || coalesce(' · ' || v_project, ''),
    v_link
  );

  return new;
end;
$$;

drop trigger if exists trg_notify_task_assignee on public.tasks;
create trigger trg_notify_task_assignee
after insert or update of assigned_to on public.tasks
for each row execute function public.notify_task_assignee();

revoke all on function public.notify_task_assignee() from public, anon, authenticated;