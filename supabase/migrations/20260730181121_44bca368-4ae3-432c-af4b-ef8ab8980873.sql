CREATE OR REPLACE FUNCTION public.chat_toggle_reaction(_message uuid, _emoji text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  SELECT true INTO existed FROM public.message_reactions
    WHERE message_id = _message AND user_id = me AND emoji = _emoji;

  -- one reaction per user per message: clear any existing choice first
  DELETE FROM public.message_reactions
    WHERE message_id = _message AND user_id = me;

  IF existed THEN
    RETURN false; -- toggled off
  END IF;

  INSERT INTO public.message_reactions(message_id, user_id, emoji)
  VALUES (_message, me, _emoji);
  RETURN true;
END $function$;