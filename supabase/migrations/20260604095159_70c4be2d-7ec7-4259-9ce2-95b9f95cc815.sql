
-- 1. Tighten onboarding-docs INSERT policy
DROP POLICY IF EXISTS "onb docs auth insert" ON storage.objects;
CREATE POLICY "onb docs auth insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'onboarding-docs'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );

-- 2. Managers can read subordinate employee records
CREATE POLICY "mgr read employee"
  ON public.employees
  FOR SELECT
  TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), id));

-- 3. Remove duplicate policies referencing public.current_employee_id();
--    keep the private.current_employee_id() variants as canonical.
DROP POLICY IF EXISTS "self read appr"                     ON public.appraisals;
DROP POLICY IF EXISTS "self read bonus"                    ON public.bonuses;
DROP POLICY IF EXISTS "self read disc"                     ON public.disciplinary_logs;
DROP POLICY IF EXISTS "self read empshift"                 ON public.employee_shifts;
DROP POLICY IF EXISTS "self read lb"                       ON public.leave_balances;
DROP POLICY IF EXISTS "self read leave"                    ON public.leave_requests;
DROP POLICY IF EXISTS "self update pending leave"          ON public.leave_requests;
DROP POLICY IF EXISTS "self create leave requests"         ON public.leave_requests;
DROP POLICY IF EXISTS "self read referral"                 ON public.referrals;
DROP POLICY IF EXISTS "self update pending referral"       ON public.referrals;
DROP POLICY IF EXISTS "self create referrals"              ON public.referrals;
DROP POLICY IF EXISTS "self read ticket"                   ON public.helpdesk_tickets;
DROP POLICY IF EXISTS "assignee read ticket"               ON public.helpdesk_tickets;
DROP POLICY IF EXISTS "assignee update ticket"             ON public.helpdesk_tickets;
DROP POLICY IF EXISTS "self update own ticket"             ON public.helpdesk_tickets;
DROP POLICY IF EXISTS "self insert ticket"                 ON public.helpdesk_tickets;
DROP POLICY IF EXISTS "self read attendance"               ON public.attendance_logs;
