DROP TRIGGER IF EXISTS tasks_notify_assignee ON public.tasks;

DELETE FROM public.notifications n
USING (
  SELECT id, row_number() OVER (
    PARTITION BY recipient_user_id, title, coalesce(body,''), coalesce(link,''), date_trunc('second', created_at)
    ORDER BY created_at, id
  ) AS rn
  FROM public.notifications
) d
WHERE n.id = d.id AND d.rn > 1;