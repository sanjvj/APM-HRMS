-- 1. Prevent self role escalation on chat_members
DROP POLICY IF EXISTS "self or admin update member" ON public.chat_members;
CREATE POLICY "self or admin update member"
ON public.chat_members FOR UPDATE TO authenticated
USING (user_id = auth.uid() OR public.is_channel_admin(channel_id, auth.uid()))
WITH CHECK (
  public.is_channel_admin(channel_id, auth.uid())
  OR (
    user_id = auth.uid()
    AND role = (SELECT m.role FROM public.chat_members m WHERE m.id = chat_members.id)
  )
);

-- 2. Channel info
CREATE OR REPLACE FUNCTION public.chat_channel_info(_channel uuid)
RETURNS TABLE(
  channel_id uuid,
  type public.chat_channel_type,
  name text,
  description text,
  created_at timestamptz,
  creator_name text,
  creator_employee_code text,
  member_count integer,
  my_role public.chat_member_role
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.id, c.type, c.name, c.description, c.created_at,
         trim(concat_ws(' ', e.first_name, e.last_name)),
         e.employee_code,
         (SELECT count(*)::int FROM public.chat_members m2 WHERE m2.channel_id = c.id),
         (SELECT m3.role FROM public.chat_members m3 WHERE m3.channel_id = c.id AND m3.user_id = auth.uid())
  FROM public.chat_channels c
  LEFT JOIN public.employees e ON e.id = c.created_by
  WHERE c.id = _channel
    AND public.is_channel_member(_channel, auth.uid());
$$;

-- 3. Richer member list
DROP FUNCTION IF EXISTS public.chat_list_channel_members(uuid);
CREATE OR REPLACE FUNCTION public.chat_list_channel_members(_channel uuid)
RETURNS TABLE(
  user_id uuid,
  employee_id uuid,
  role public.chat_member_role,
  full_name text,
  employee_code text,
  designation text,
  joined_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT m.user_id, m.employee_id, m.role,
         trim(concat_ws(' ', e.first_name, e.last_name)) AS full_name,
         e.employee_code,
         e.designation,
         m.joined_at
  FROM public.chat_members m
  LEFT JOIN public.employees e ON e.id = m.employee_id
  WHERE m.channel_id = _channel
    AND public.is_channel_member(_channel, auth.uid());
$$;

-- 4. Role management
CREATE OR REPLACE FUNCTION public.chat_set_member_role(_channel uuid, _user uuid, _role public.chat_member_role)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  admin_count int;
BEGIN
  IF NOT public.is_channel_admin(_channel, auth.uid()) THEN
    RAISE EXCEPTION 'Only group admins can change roles';
  END IF;
  IF _role = 'MEMBER' THEN
    SELECT count(*) INTO admin_count FROM public.chat_members
      WHERE channel_id = _channel AND role = 'ADMIN';
    IF admin_count <= 1 AND EXISTS (
      SELECT 1 FROM public.chat_members WHERE channel_id = _channel AND user_id = _user AND role = 'ADMIN'
    ) THEN
      RAISE EXCEPTION 'A group needs at least one admin';
    END IF;
  END IF;
  UPDATE public.chat_members SET role = _role WHERE channel_id = _channel AND user_id = _user;
END;
$$;

-- 5. Remove / leave
CREATE OR REPLACE FUNCTION public.chat_remove_member(_channel uuid, _user uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  admin_count int;
  is_target_admin boolean;
BEGIN
  IF _user <> auth.uid() AND NOT public.is_channel_admin(_channel, auth.uid()) THEN
    RAISE EXCEPTION 'Only group admins can remove members';
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.chat_members WHERE channel_id = _channel AND user_id = _user AND role = 'ADMIN')
    INTO is_target_admin;
  IF is_target_admin THEN
    SELECT count(*) INTO admin_count FROM public.chat_members WHERE channel_id = _channel AND role = 'ADMIN';
    IF admin_count <= 1 AND (SELECT count(*) FROM public.chat_members WHERE channel_id = _channel) > 1 THEN
      RAISE EXCEPTION 'Make someone else an admin first';
    END IF;
  END IF;
  DELETE FROM public.chat_members WHERE channel_id = _channel AND user_id = _user;
END;
$$;

-- 6. Add members
CREATE OR REPLACE FUNCTION public.chat_add_members(_channel uuid, _users uuid[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_channel_admin(_channel, auth.uid()) THEN
    RAISE EXCEPTION 'Only group admins can add members';
  END IF;
  INSERT INTO public.chat_members (channel_id, user_id, employee_id, role)
  SELECT _channel, u, (SELECT e.id FROM public.employees e WHERE e.user_id = u AND e.is_deleted = false LIMIT 1), 'MEMBER'
  FROM unnest(_users) AS u
  ON CONFLICT (channel_id, user_id) DO NOTHING;
END;
$$;

-- 7. Update group name/description (admins only)
CREATE OR REPLACE FUNCTION public.chat_update_channel(_channel uuid, _name text, _description text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_channel_admin(_channel, auth.uid()) THEN
    RAISE EXCEPTION 'Only group admins can edit the group';
  END IF;
  UPDATE public.chat_channels
     SET name = coalesce(nullif(trim(_name), ''), name),
         description = nullif(trim(coalesce(_description, '')), ''),
         updated_at = now()
   WHERE id = _channel AND type <> 'DM';
END;
$$;

-- 8. Peer profile (only for people you share a channel with)
CREATE OR REPLACE FUNCTION public.chat_peer_profile(_user uuid)
RETURNS TABLE(
  user_id uuid,
  employee_id uuid,
  full_name text,
  employee_code text,
  designation text,
  department text,
  location text,
  email text,
  phone text,
  date_of_joining date,
  manager_name text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT e.user_id, e.id,
         trim(concat_ws(' ', e.first_name, e.last_name)),
         e.employee_code, e.designation,
         bf.name, l.name, e.email, e.phone, e.date_of_joining,
         trim(concat_ws(' ', mgr.first_name, mgr.last_name))
  FROM public.employees e
  LEFT JOIN public.business_functions bf ON bf.id = e.business_function_id
  LEFT JOIN public.locations l ON l.id = e.location_id
  LEFT JOIN public.employees mgr ON mgr.id = e.reporting_manager_id
  WHERE e.user_id = _user
    AND e.is_deleted = false
    AND auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.chat_members a
      JOIN public.chat_members b ON b.channel_id = a.channel_id
      WHERE a.user_id = auth.uid() AND b.user_id = _user
    );
$$;

REVOKE ALL ON FUNCTION public.chat_channel_info(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_list_channel_members(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_set_member_role(uuid, uuid, public.chat_member_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_remove_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_add_members(uuid, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_update_channel(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chat_peer_profile(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.chat_channel_info(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_list_channel_members(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_set_member_role(uuid, uuid, public.chat_member_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_remove_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_add_members(uuid, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_update_channel(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_peer_profile(uuid) TO authenticated;