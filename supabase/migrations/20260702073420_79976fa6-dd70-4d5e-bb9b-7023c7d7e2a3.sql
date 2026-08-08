-- Add attachment columns to chat_messages
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS file_url text,
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS file_size bigint,
  ADD COLUMN IF NOT EXISTS mime_type text;

-- Allow messages with only an attachment (no text). content may be empty when a file is attached.
ALTER TABLE public.chat_messages ALTER COLUMN content DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chat_messages_content_or_file_chk'
  ) THEN
    ALTER TABLE public.chat_messages
      ADD CONSTRAINT chat_messages_content_or_file_chk
      CHECK (
        (content IS NOT NULL AND length(trim(content)) > 0)
        OR file_url IS NOT NULL
      );
  END IF;
END $$;

-- Storage RLS: only channel members can read/write objects for their channel.
-- Path convention: <channel_id>/<uuid>-<filename>
DROP POLICY IF EXISTS "chat_attachments_select_members" ON storage.objects;
DROP POLICY IF EXISTS "chat_attachments_insert_members" ON storage.objects;
DROP POLICY IF EXISTS "chat_attachments_delete_members" ON storage.objects;

CREATE POLICY "chat_attachments_select_members"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND public.is_channel_member(((storage.foldername(name))[1])::uuid, auth.uid())
  );

CREATE POLICY "chat_attachments_insert_members"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND public.is_channel_member(((storage.foldername(name))[1])::uuid, auth.uid())
  );

CREATE POLICY "chat_attachments_delete_members"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND public.is_channel_member(((storage.foldername(name))[1])::uuid, auth.uid())
  );
