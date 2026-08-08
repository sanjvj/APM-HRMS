
-- 1. Columns
ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS escalated_to_id uuid REFERENCES public.employees(id),
  ADD COLUMN IF NOT EXISTS escalation_level smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz,
  ADD COLUMN IF NOT EXISTS appeal_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS appealed_at timestamptz,
  ADD COLUMN IF NOT EXISTS appeal_reason text;

CREATE INDEX IF NOT EXISTS idx_leave_approver ON public.leave_requests(approver_id) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_leave_escalated_to ON public.leave_requests(escalated_to_id) WHERE status = 'PENDING';

-- 2. Trigger: auto-assign approver on INSERT
CREATE OR REPLACE FUNCTION public.assign_leave_approver()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mgr uuid;
BEGIN
  IF NEW.status = 'PENDING' AND NEW.approver_id IS NULL THEN
    SELECT reporting_manager_id INTO mgr FROM public.employees WHERE id = NEW.employee_id;
    NEW.approver_id := mgr;
    IF mgr IS NULL THEN
      NEW.metadata := COALESCE(NEW.metadata, '{}'::jsonb) || jsonb_build_object('needs_md_override', true);
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_assign_leave_approver ON public.leave_requests;
CREATE TRIGGER trg_assign_leave_approver
BEFORE INSERT ON public.leave_requests
FOR EACH ROW EXECUTE FUNCTION public.assign_leave_approver();

-- 3. Trigger: stamp rejection timestamps + appeal deadline
CREATE OR REPLACE FUNCTION public.stamp_leave_rejection()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW.status='REJECTED'::request_status AND OLD.status IS DISTINCT FROM NEW.status THEN
    NEW.rejected_at := COALESCE(NEW.rejected_at, now());
    IF NEW.escalation_level = 0 THEN
      NEW.appeal_deadline := NEW.rejected_at + interval '3 days';
    ELSE
      -- Already escalated; no further appeals.
      NEW.appeal_deadline := NULL;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_stamp_leave_rejection ON public.leave_requests;
CREATE TRIGGER trg_stamp_leave_rejection
BEFORE UPDATE ON public.leave_requests
FOR EACH ROW EXECUTE FUNCTION public.stamp_leave_rejection();

-- 4. Notify escalated approver on appeal
CREATE OR REPLACE FUNCTION public.notify_on_leave_appeal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  approver_user uuid;
  emp_name text;
BEGIN
  IF TG_OP='UPDATE'
     AND NEW.escalation_level > COALESCE(OLD.escalation_level,0)
     AND NEW.escalated_to_id IS NOT NULL THEN
    SELECT user_id INTO approver_user FROM public.employees WHERE id = NEW.escalated_to_id;
    SELECT trim(concat_ws(' ', first_name, last_name)) INTO emp_name
      FROM public.employees WHERE id = NEW.employee_id;
    IF approver_user IS NOT NULL THEN
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (approver_user, 'LEAVE',
        'Leave appeal escalated to you — ' || COALESCE(emp_name, 'employee'),
        COALESCE(NEW.leave_type::text,'') || ' ' || NEW.start_date::text || ' → ' || NEW.end_date::text,
        '/leaves');
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_leave_appeal ON public.leave_requests;
CREATE TRIGGER trg_notify_leave_appeal
AFTER UPDATE ON public.leave_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_on_leave_appeal();

-- 5. RLS: replace approver policies with strict hierarchy
DROP POLICY IF EXISTS "approver read leave" ON public.leave_requests;
DROP POLICY IF EXISTS "approver update leave" ON public.leave_requests;
DROP POLICY IF EXISTS "hr read leave" ON public.leave_requests;

CREATE POLICY "assigned approver read leave"
ON public.leave_requests FOR SELECT TO authenticated
USING (
  approver_id = public.employee_id_of_user(auth.uid())
  OR escalated_to_id = public.employee_id_of_user(auth.uid())
);

CREATE POLICY "assigned approver update leave"
ON public.leave_requests FOR UPDATE TO authenticated
USING (
  (approver_id = public.employee_id_of_user(auth.uid())
    OR escalated_to_id = public.employee_id_of_user(auth.uid()))
  AND status = 'PENDING'::request_status
)
WITH CHECK (
  approver_id = public.employee_id_of_user(auth.uid())
  OR escalated_to_id = public.employee_id_of_user(auth.uid())
);

CREATE POLICY "hr read leave (records only)"
ON public.leave_requests FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'HR'::app_role));
