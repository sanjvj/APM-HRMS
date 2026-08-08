
CREATE OR REPLACE FUNCTION public.chat_list_my_channels()
RETURNS TABLE (
  channel_id uuid,
  type public.chat_channel_type,
  name text,
  description text,
  updated_at timestamptz,
  my_last_read timestamptz,
  my_role public.chat_member_role,
  member_count int,
  last_message_id uuid,
  last_message_content text,
  last_message_at timestamptz,
  last_sender_user_id uuid,
  unread_count int,
  other_full_name text,
  other_employee_code text,
  other_user_id uuid
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (SELECT auth.uid() AS uid),
  my_channels AS (
    SELECT c.*, mm.last_read_at AS my_last_read, mm.role AS my_role
    FROM public.chat_channels c
    JOIN public.chat_members mm ON mm.channel_id = c.id
    JOIN me ON mm.user_id = me.uid
  ),
  member_counts AS (
    SELECT channel_id, COUNT(*)::int AS cnt
    FROM public.chat_members
    WHERE channel_id IN (SELECT id FROM my_channels)
    GROUP BY channel_id
  ),
  last_msg AS (
    SELECT DISTINCT ON (m.channel_id) m.channel_id, m.id, m.content, m.created_at, m.sender_user_id
    FROM public.chat_messages m
    WHERE m.channel_id IN (SELECT id FROM my_channels) AND m.deleted_at IS NULL
    ORDER BY m.channel_id, m.created_at DESC
  ),
  unread AS (
    SELECT m.channel_id, COUNT(*)::int AS cnt
    FROM public.chat_messages m
    JOIN my_channels mc ON mc.id = m.channel_id
    CROSS JOIN me
    WHERE m.deleted_at IS NULL
      AND m.sender_user_id <> me.uid
      AND m.created_at > mc.my_last_read
    GROUP BY m.channel_id
  ),
  dm_other AS (
    SELECT mc.id AS channel_id,
           om.user_id AS other_user_id,
           trim(concat_ws(' ', e.first_name, e.last_name)) AS other_full_name,
           e.employee_code AS other_employee_code
    FROM my_channels mc
    JOIN public.chat_members om ON om.channel_id = mc.id
    LEFT JOIN public.employees e ON e.id = om.employee_id
    CROSS JOIN me
    WHERE mc.type = 'DM' AND om.user_id <> me.uid
  )
  SELECT
    mc.id, mc.type, mc.name, mc.description, mc.updated_at,
    mc.my_last_read, mc.my_role,
    COALESCE(memc.cnt, 0),
    lm.id, lm.content, lm.created_at, lm.sender_user_id,
    COALESCE(u.cnt, 0),
    d.other_full_name, d.other_employee_code, d.other_user_id
  FROM my_channels mc
  LEFT JOIN member_counts memc ON memc.channel_id = mc.id
  LEFT JOIN last_msg lm ON lm.channel_id = mc.id
  LEFT JOIN unread u ON u.channel_id = mc.id
  LEFT JOIN dm_other d ON d.channel_id = mc.id
  ORDER BY COALESCE(lm.created_at, mc.updated_at) DESC;
$$;

CREATE OR REPLACE FUNCTION public.chat_list_channel_members(_channel uuid)
RETURNS TABLE (
  user_id uuid,
  employee_id uuid,
  role public.chat_member_role,
  full_name text,
  employee_code text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.user_id, m.employee_id, m.role,
         trim(concat_ws(' ', e.first_name, e.last_name)) AS full_name,
         e.employee_code
  FROM public.chat_members m
  LEFT JOIN public.employees e ON e.id = m.employee_id
  WHERE m.channel_id = _channel
    AND public.is_channel_member(_channel, auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.chat_list_messages(_channel uuid, _limit int DEFAULT 200)
RETURNS SETOF public.chat_messages
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT *
  FROM public.chat_messages
  WHERE channel_id = _channel
    AND deleted_at IS NULL
    AND public.is_channel_member(_channel, auth.uid())
  ORDER BY created_at ASC
  LIMIT GREATEST(1, LEAST(_limit, 500));
$$;

-- Directory for starting new chats: names + user ids for all active employees the caller can see.
-- We limit to employees that have a linked user so DMs can actually route messages.
CREATE OR REPLACE FUNCTION public.chat_employee_directory()
RETURNS TABLE (user_id uuid, employee_id uuid, full_name text, employee_code text, designation text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.user_id, e.id,
         trim(concat_ws(' ', e.first_name, e.last_name)),
         e.employee_code,
         e.designation
  FROM public.employees e
  WHERE e.is_deleted = false
    AND e.user_id IS NOT NULL
    AND e.user_id <> auth.uid()
    AND auth.uid() IS NOT NULL
  ORDER BY e.first_name, e.last_name;
$$;

REVOKE ALL ON FUNCTION public.chat_list_my_channels() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_list_channel_members(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_list_messages(uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_employee_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_list_my_channels() TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_list_channel_members(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_list_messages(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_employee_directory() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_or_create_dm(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.get_or_create_dm(uuid) FROM anon;
