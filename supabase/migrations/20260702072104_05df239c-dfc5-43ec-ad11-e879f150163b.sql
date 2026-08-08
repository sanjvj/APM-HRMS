
-- Enums
DO $$ BEGIN
  CREATE TYPE public.chat_channel_type AS ENUM ('DM','GROUP','COMMUNITY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.chat_member_role AS ENUM ('ADMIN','MEMBER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Channels
CREATE TABLE public.chat_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type public.chat_channel_type NOT NULL,
  name text,
  description text,
  avatar_url text,
  created_by uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_channels TO authenticated;
GRANT ALL ON public.chat_channels TO service_role;
ALTER TABLE public.chat_channels ENABLE ROW LEVEL SECURITY;

-- Members
CREATE TABLE public.chat_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  role public.chat_member_role NOT NULL DEFAULT 'MEMBER',
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel_id, user_id)
);
CREATE INDEX chat_members_user_idx ON public.chat_members(user_id);
CREATE INDEX chat_members_channel_idx ON public.chat_members(channel_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_members TO authenticated;
GRANT ALL ON public.chat_members TO service_role;
ALTER TABLE public.chat_members ENABLE ROW LEVEL SECURITY;

-- Messages
CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL,
  sender_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  content text NOT NULL CHECK (length(content) > 0 AND length(content) <= 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
CREATE INDEX chat_messages_channel_created_idx ON public.chat_messages(channel_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Helpers (SECURITY DEFINER to avoid recursive RLS)
CREATE OR REPLACE FUNCTION public.is_channel_member(_channel uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.chat_members WHERE channel_id = _channel AND user_id = _user);
$$;

CREATE OR REPLACE FUNCTION public.is_channel_admin(_channel uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.chat_members WHERE channel_id = _channel AND user_id = _user AND role = 'ADMIN');
$$;

-- updated_at trigger + bump channel on new message
CREATE TRIGGER chat_channels_touch BEFORE UPDATE ON public.chat_channels
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.chat_messages_bump_channel()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE public.chat_channels SET updated_at = now() WHERE id = NEW.channel_id;
  RETURN NEW;
END $$;
CREATE TRIGGER chat_messages_bump AFTER INSERT ON public.chat_messages
FOR EACH ROW EXECUTE FUNCTION public.chat_messages_bump_channel();

-- Validate channel name for group/community
CREATE OR REPLACE FUNCTION public.chat_channels_validate()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.type IN ('GROUP','COMMUNITY') AND (NEW.name IS NULL OR length(trim(NEW.name)) = 0) THEN
    RAISE EXCEPTION 'Group/Community channels require a name';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chat_channels_validate_trg BEFORE INSERT OR UPDATE ON public.chat_channels
FOR EACH ROW EXECUTE FUNCTION public.chat_channels_validate();

-- Open or create a DM between the current user and _other_user
CREATE OR REPLACE FUNCTION public.get_or_create_dm(_other_user uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  existing uuid;
  new_channel uuid;
  me_emp uuid;
  other_emp uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _other_user IS NULL OR _other_user = me THEN RAISE EXCEPTION 'Invalid recipient'; END IF;

  SELECT c.id INTO existing
  FROM public.chat_channels c
  WHERE c.type = 'DM'
    AND EXISTS (SELECT 1 FROM public.chat_members m1 WHERE m1.channel_id = c.id AND m1.user_id = me)
    AND EXISTS (SELECT 1 FROM public.chat_members m2 WHERE m2.channel_id = c.id AND m2.user_id = _other_user)
    AND (SELECT COUNT(*) FROM public.chat_members m3 WHERE m3.channel_id = c.id) = 2
  LIMIT 1;

  IF existing IS NOT NULL THEN RETURN existing; END IF;

  SELECT id INTO me_emp FROM public.employees WHERE user_id = me LIMIT 1;
  SELECT id INTO other_emp FROM public.employees WHERE user_id = _other_user LIMIT 1;

  INSERT INTO public.chat_channels(type, created_by) VALUES ('DM', me_emp) RETURNING id INTO new_channel;
  INSERT INTO public.chat_members(channel_id, user_id, employee_id, role) VALUES
    (new_channel, me, me_emp, 'MEMBER'),
    (new_channel, _other_user, other_emp, 'MEMBER');
  RETURN new_channel;
END $$;

-- Auto-add creator as admin for GROUP/COMMUNITY
CREATE OR REPLACE FUNCTION public.chat_channel_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE creator_user uuid;
BEGIN
  IF NEW.type IN ('GROUP','COMMUNITY') AND NEW.created_by IS NOT NULL THEN
    SELECT user_id INTO creator_user FROM public.employees WHERE id = NEW.created_by;
    IF creator_user IS NOT NULL THEN
      INSERT INTO public.chat_members(channel_id, user_id, employee_id, role)
      VALUES (NEW.id, creator_user, NEW.created_by, 'ADMIN')
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chat_channel_after_insert_trg AFTER INSERT ON public.chat_channels
FOR EACH ROW EXECUTE FUNCTION public.chat_channel_after_insert();

-- RLS Policies: chat_channels
CREATE POLICY "members read channels" ON public.chat_channels FOR SELECT TO authenticated
USING (public.is_channel_member(id, auth.uid()));

CREATE POLICY "auth create channels" ON public.chat_channels FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "admins update channels" ON public.chat_channels FOR UPDATE TO authenticated
USING (public.is_channel_admin(id, auth.uid()))
WITH CHECK (public.is_channel_admin(id, auth.uid()));

CREATE POLICY "admins delete non-dm channels" ON public.chat_channels FOR DELETE TO authenticated
USING (public.is_channel_admin(id, auth.uid()) AND type <> 'DM');

-- RLS: chat_members
CREATE POLICY "members read members" ON public.chat_members FOR SELECT TO authenticated
USING (public.is_channel_member(channel_id, auth.uid()));

-- Admin can add anyone; a user can add themselves only when no members exist yet (bootstrap during DM creation via SECURITY DEFINER handles this without RLS)
CREATE POLICY "admins add members" ON public.chat_members FOR INSERT TO authenticated
WITH CHECK (
  public.is_channel_admin(channel_id, auth.uid())
  OR NOT EXISTS (SELECT 1 FROM public.chat_members m WHERE m.channel_id = chat_members.channel_id)
);

CREATE POLICY "admins remove or self leave" ON public.chat_members FOR DELETE TO authenticated
USING (public.is_channel_admin(channel_id, auth.uid()) OR user_id = auth.uid());

CREATE POLICY "self or admin update member" ON public.chat_members FOR UPDATE TO authenticated
USING (user_id = auth.uid() OR public.is_channel_admin(channel_id, auth.uid()))
WITH CHECK (user_id = auth.uid() OR public.is_channel_admin(channel_id, auth.uid()));

-- RLS: chat_messages
CREATE POLICY "members read messages" ON public.chat_messages FOR SELECT TO authenticated
USING (public.is_channel_member(channel_id, auth.uid()));

CREATE POLICY "members send messages" ON public.chat_messages FOR INSERT TO authenticated
WITH CHECK (
  sender_user_id = auth.uid()
  AND public.is_channel_member(channel_id, auth.uid())
);

CREATE POLICY "sender edits own messages" ON public.chat_messages FOR UPDATE TO authenticated
USING (sender_user_id = auth.uid())
WITH CHECK (sender_user_id = auth.uid());

CREATE POLICY "sender deletes own messages" ON public.chat_messages FOR DELETE TO authenticated
USING (sender_user_id = auth.uid());

-- Realtime
ALTER TABLE public.chat_messages REPLICA IDENTITY FULL;
ALTER TABLE public.chat_channels REPLICA IDENTITY FULL;
ALTER TABLE public.chat_members REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_channels;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_members;
