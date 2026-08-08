
-- 1. Extend chat_messages
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS reply_to_id UUID NULL REFERENCES public.chat_messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS mentions JSONB NULL;

CREATE INDEX IF NOT EXISTS chat_messages_reply_to_id_idx ON public.chat_messages(reply_to_id);

-- 2. Helper: get channel_id of a message (SECURITY DEFINER to bypass RLS in policy checks)
CREATE OR REPLACE FUNCTION public.message_channel(_msg uuid)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT channel_id FROM public.chat_messages WHERE id = _msg;
$$;

-- 3. message_reactions table
CREATE TABLE IF NOT EXISTS public.message_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT message_reactions_unique UNIQUE (message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS message_reactions_message_id_idx ON public.message_reactions(message_id);

GRANT SELECT, INSERT, DELETE ON public.message_reactions TO authenticated;
GRANT ALL ON public.message_reactions TO service_role;

ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Channel members can view reactions"
  ON public.message_reactions FOR SELECT
  TO authenticated
  USING (public.is_channel_member(public.message_channel(message_id), auth.uid()));

CREATE POLICY "Channel members can add own reactions"
  ON public.message_reactions FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_channel_member(public.message_channel(message_id), auth.uid())
  );

CREATE POLICY "Users can remove own reactions"
  ON public.message_reactions FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- 4. RPC: list reactions in a channel
CREATE OR REPLACE FUNCTION public.chat_list_reactions(_channel uuid)
RETURNS TABLE(message_id uuid, emoji text, user_id uuid)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.message_id, r.emoji, r.user_id
  FROM public.message_reactions r
  JOIN public.chat_messages m ON m.id = r.message_id
  WHERE m.channel_id = _channel
    AND public.is_channel_member(_channel, auth.uid());
$$;

-- 5. RPC: toggle reaction
CREATE OR REPLACE FUNCTION public.chat_toggle_reaction(_message uuid, _emoji text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  ch uuid;
  existed boolean;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _emoji IS NULL OR length(trim(_emoji)) = 0 THEN RAISE EXCEPTION 'Emoji required'; END IF;

  SELECT channel_id INTO ch FROM public.chat_messages WHERE id = _message;
  IF ch IS NULL THEN RAISE EXCEPTION 'Message not found'; END IF;
  IF NOT public.is_channel_member(ch, me) THEN RAISE EXCEPTION 'Not a channel member'; END IF;

  DELETE FROM public.message_reactions
    WHERE message_id = _message AND user_id = me AND emoji = _emoji
    RETURNING true INTO existed;

  IF existed THEN
    RETURN false; -- removed
  END IF;

  INSERT INTO public.message_reactions(message_id, user_id, emoji)
  VALUES (_message, me, _emoji);
  RETURN true; -- added
END $$;

-- 6. Realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
