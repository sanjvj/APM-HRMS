
-- 1) Helpdesk attachment uploads: require path uid/<ticket_id>/... with an accessible ticket
CREATE OR REPLACE FUNCTION public.can_access_helpdesk_ticket(_user uuid, _ticket uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.helpdesk_tickets t
    JOIN public.employees e ON e.id = t.raised_by_employee_id
    WHERE t.id = _ticket
      AND (
        e.user_id = _user
        OR t.assigned_to_user_id = _user
        OR public.manages_employee_recursive(_user, e.id)
        OR public.has_any_role(_user, ARRAY['MD'::app_role, 'HR'::app_role])
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_access_helpdesk_ticket(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_helpdesk_ticket(uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "helpdesk_bucket_write" ON storage.objects;
CREATE POLICY "helpdesk_bucket_write"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'helpdesk'
  AND owner = auth.uid()
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (storage.foldername(name))[2] IS NOT NULL
  AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
  AND public.can_access_helpdesk_ticket(auth.uid(), ((storage.foldername(name))[2])::uuid)
);

-- 2) Onboarding videos: direct object reads limited to MD/HR (app serves signed URLs)
DROP POLICY IF EXISTS "onb videos authed read" ON storage.objects;
CREATE POLICY "onb videos admin read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'onboarding-videos'
  AND public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role])
);

-- 3) KRA revision requests: strict recursive subtree scoping
DROP POLICY IF EXISTS "kra_rev insert by manager" ON public.kra_revision_log;
CREATE POLICY "kra_rev insert by manager"
ON public.kra_revision_log FOR INSERT TO authenticated
WITH CHECK (
  requested_by = auth.uid()
  AND status = 'PENDING'::kra_revision_status
  AND EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = kra_revision_log.employee_id
      AND e.is_deleted = false
  )
  AND (
    public.has_role(auth.uid(), 'MD'::app_role)
    OR public.manages_employee_recursive(auth.uid(), kra_revision_log.employee_id)
  )
);
