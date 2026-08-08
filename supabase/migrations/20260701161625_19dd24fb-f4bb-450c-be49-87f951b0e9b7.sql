
CREATE POLICY "helpdesk_bucket_read" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'helpdesk' AND (
    owner = auth.uid()
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
    OR EXISTS (
      SELECT 1 FROM public.helpdesk_attachments a
      JOIN public.helpdesk_tickets t ON t.id = a.ticket_id
      JOIN public.employees e ON e.id = t.raised_by_employee_id
      WHERE a.storage_path = storage.objects.name AND (
        e.user_id = auth.uid()
        OR t.assigned_to_user_id = auth.uid()
        OR public.manages_employee_recursive(auth.uid(), e.id)
      )
    )
  )
);
CREATE POLICY "helpdesk_bucket_write" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'helpdesk' AND owner = auth.uid());
