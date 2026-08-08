create or replace function public.is_collab_parent_visible(_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tasks c
    where c.parent_task_id = _task_id
      and c.is_collaboration
      and c.assigned_to is not null
      and (
        c.assigned_to = public.current_employee_id()
        or public.manages_employee_recursive(auth.uid(), c.assigned_to)
      )
  )
$$;

revoke all on function public.is_collab_parent_visible(uuid) from public, anon;
grant execute on function public.is_collab_parent_visible(uuid) to authenticated;

drop policy if exists tasks_collab_parent_read on public.tasks;
create policy tasks_collab_parent_read on public.tasks
for select to authenticated
using (public.is_collab_parent_visible(id));