ALTER TABLE public.chat_members
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz NOT NULL DEFAULT '-infinity';

CREATE OR REPLACE FUNCTION public.chat_list_receipts(_channel uuid)
RETURNS TABLE (user_id uuid, last_read_at timestamptz, delivered_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.user_id, m.last_read_at, m.delivered_at
  FROM public.chat_members m
  WHERE m.channel_id = _channel
    AND EXISTS (
      SELECT 1 FROM public.chat_members me
      WHERE me.channel_id = _channel AND me.user_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.chat_list_receipts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_list_receipts(uuid) TO authenticated;

ALTER TABLE public.chat_members REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_members;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;