
-- 1) exit_requests: new columns
ALTER TABLE public.exit_requests
  ADD COLUMN IF NOT EXISTS gate1_approver_id uuid REFERENCES public.employees(id),
  ADD COLUMN IF NOT EXISTS gate1_status text NOT NULL DEFAULT 'pending'
    CHECK (gate1_status IN ('pending','accepted','flagged','skipped')),
  ADD COLUMN IF NOT EXISTS gate1_note text,
  ADD COLUMN IF NOT EXISTS gate1_decided_at timestamptz,
  ADD COLUMN IF NOT EXISTS gate1_decided_by uuid,
  ADD COLUMN IF NOT EXISTS gate1_confirmed_lwd date,
  ADD COLUMN IF NOT EXISTS gate2_hr_user_id uuid,
  ADD COLUMN IF NOT EXISTS gate2_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS gate2_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS checklist_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS experience_letter_blocked_reason text,
  ADD COLUMN IF NOT EXISTS caution_deposit_forfeited boolean NOT NULL DEFAULT false;

-- 2) 9-item exit checklist table
CREATE TABLE IF NOT EXISTS public.exit_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exit_id uuid NOT NULL REFERENCES public.exit_requests(id) ON DELETE CASCADE,
  code text NOT NULL,
  label text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','DONE','NA')),
  notes text,
  completed_at timestamptz,
  completed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exit_id, code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exit_checklist_items TO authenticated;
GRANT ALL ON public.exit_checklist_items TO service_role;
ALTER TABLE public.exit_checklist_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "exit_checklist_read" ON public.exit_checklist_items FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.exit_requests r
  WHERE r.id = exit_checklist_items.exit_id
    AND (r.employee_id = public.current_employee_id()
         OR public.manages_employee_recursive(auth.uid(), r.employee_id)
         OR public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]))
));

CREATE POLICY "exit_checklist_hr_md_write" ON public.exit_checklist_items FOR ALL TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]));

CREATE TRIGGER trg_exit_checklist_updated_at BEFORE UPDATE ON public.exit_checklist_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3) Seed + gate1 assign function
CREATE OR REPLACE FUNCTION public.seed_exit_checklist(_exit_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
BEGIN
  INSERT INTO public.exit_checklist_items(exit_id, code, label) VALUES
    (_exit_id,'ID_CARD','Return ID card'),
    (_exit_id,'ASSETS_RETURN','Return laptop / company assets'),
    (_exit_id,'EMAIL_DEACTIVATION','Deactivate email & system access'),
    (_exit_id,'KT_HANDOVER','Knowledge transfer & handover'),
    (_exit_id,'PENDING_TASKS','Close pending tasks & projects'),
    (_exit_id,'EXPENSE_SETTLEMENT','Settle pending expenses & reimbursements'),
    (_exit_id,'ESI_PF_TRANSFER','ESI / PF transfer paperwork'),
    (_exit_id,'BIOMETRIC_REMOVAL','Remove biometric enrolment'),
    (_exit_id,'EXIT_INTERVIEW','Complete exit interview')
  ON CONFLICT DO NOTHING;
END $$;

-- 4) Assign gate1 approver based on employee tier
CREATE OR REPLACE FUNCTION public.fn_assign_exit_gate1(_exit_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE
  emp_id uuid;
  emp_user uuid;
  is_md boolean := false;
  is_leader boolean := false;
  mgr_id uuid;
  md_emp uuid;
BEGIN
  SELECT employee_id INTO emp_id FROM public.exit_requests WHERE id=_exit_id;
  SELECT user_id, reporting_manager_id INTO emp_user, mgr_id FROM public.employees WHERE id=emp_id;

  IF emp_user IS NOT NULL THEN
    SELECT public.has_role(emp_user,'MD'::app_role) INTO is_md;
    SELECT public.has_role(emp_user,'LEADER'::app_role) INTO is_leader;
  END IF;

  IF is_md THEN
    UPDATE public.exit_requests
       SET gate1_approver_id=NULL, gate1_status='skipped', gate1_decided_at=now()
     WHERE id=_exit_id;
  ELSIF is_leader THEN
    SELECT e.id INTO md_emp
      FROM public.user_roles ur JOIN public.employees e ON e.user_id=ur.user_id
     WHERE ur.role='MD'::app_role AND e.is_deleted=false
     ORDER BY e.created_at ASC LIMIT 1;
    UPDATE public.exit_requests
       SET gate1_approver_id=md_emp, gate1_status='pending'
     WHERE id=_exit_id;
  ELSE
    UPDATE public.exit_requests
       SET gate1_approver_id=mgr_id, gate1_status='pending'
     WHERE id=_exit_id;
  END IF;
END $$;

-- 5) Notify HR on gate1 completion
CREATE OR REPLACE FUNCTION public.notify_hr_on_exit_gate1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE hr_user uuid; emp_name text;
BEGIN
  IF TG_OP='UPDATE'
     AND NEW.gate1_status IN ('accepted','skipped')
     AND OLD.gate1_status IS DISTINCT FROM NEW.gate1_status THEN
    UPDATE public.exit_requests SET status='PENDING_HR', current_stage='HR' WHERE id=NEW.id;
    SELECT trim(concat_ws(' ', first_name, last_name)) INTO emp_name
      FROM public.employees WHERE id=NEW.employee_id;
    FOR hr_user IN SELECT user_id FROM public.user_roles WHERE role='HR'::app_role LOOP
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (hr_user,'EXIT',
        'Resignation reached HR — ' || COALESCE(emp_name,'employee'),
        'Gate 1 ' || NEW.gate1_status || '. Please start the exit checklist.',
        '/exit/detail/' || NEW.id);
    END LOOP;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_exit_notify_hr_gate1 ON public.exit_requests;
CREATE TRIGGER trg_exit_notify_hr_gate1 AFTER UPDATE ON public.exit_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_hr_on_exit_gate1();

-- 6) Notify gate1 approver when exit is submitted
CREATE OR REPLACE FUNCTION public.notify_gate1_on_exit_submit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE app_user uuid; emp_name text;
BEGIN
  IF NEW.gate1_approver_id IS NOT NULL
     AND NEW.gate1_status='pending'
     AND (TG_OP='INSERT' OR OLD.gate1_approver_id IS DISTINCT FROM NEW.gate1_approver_id) THEN
    SELECT user_id INTO app_user FROM public.employees WHERE id=NEW.gate1_approver_id;
    SELECT trim(concat_ws(' ', first_name, last_name)) INTO emp_name
      FROM public.employees WHERE id=NEW.employee_id;
    IF app_user IS NOT NULL THEN
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (app_user,'EXIT',
        'Resignation to review — ' || COALESCE(emp_name,'employee'),
        'You are Gate 1 approver. Accept or flag for discussion.',
        '/exit/detail/' || NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_exit_notify_gate1 ON public.exit_requests;
CREATE TRIGGER trg_exit_notify_gate1 AFTER INSERT OR UPDATE ON public.exit_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_gate1_on_exit_submit();

-- 7) Notice period + caution deposit forfeiture
CREATE OR REPLACE FUNCTION public.fn_exit_notice_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE
  emp_type text;
  effective_lwd date;
  required_end date;
BEGIN
  effective_lwd := COALESCE(NEW.actual_lwd, NEW.gate1_confirmed_lwd, NEW.requested_lwd);
  IF NEW.resignation_date IS NOT NULL AND effective_lwd IS NOT NULL THEN
    required_end := NEW.resignation_date + NEW.notice_days_required;
    IF effective_lwd < required_end THEN
      SELECT employment_type::text INTO emp_type FROM public.employees WHERE id = NEW.employee_id;
      IF emp_type = 'NR' THEN
        NEW.caution_deposit_forfeited := true;
      END IF;
      NEW.experience_letter_blocked_reason := 'Notice period not served';
    ELSE
      NEW.caution_deposit_forfeited := false;
      IF NEW.experience_letter_blocked_reason = 'Notice period not served' THEN
        NEW.experience_letter_blocked_reason := NULL;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_exit_notice_guard ON public.exit_requests;
CREATE TRIGGER trg_exit_notice_guard BEFORE INSERT OR UPDATE ON public.exit_requests
FOR EACH ROW EXECUTE FUNCTION public.fn_exit_notice_guard();

-- 8) Mark employee inactive on relieve/paid
CREATE OR REPLACE FUNCTION public.fn_exit_mark_inactive()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW.status IN ('RELIEVED','PAID')
     AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.employees
       SET lifecycle_stage='inactive'
     WHERE id=NEW.employee_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_exit_mark_inactive ON public.exit_requests;
CREATE TRIGGER trg_exit_mark_inactive AFTER UPDATE ON public.exit_requests
FOR EACH ROW EXECUTE FUNCTION public.fn_exit_mark_inactive();

-- 9) RLS: allow gate1 approver to update their own gate
DROP POLICY IF EXISTS "manager approve exit" ON public.exit_requests;
CREATE POLICY "gate1 approver update" ON public.exit_requests
FOR UPDATE TO authenticated
USING (
  gate1_status = 'pending'
  AND gate1_approver_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = gate1_approver_id AND e.user_id = auth.uid()
  )
)
WITH CHECK (
  gate1_approver_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = gate1_approver_id AND e.user_id = auth.uid()
  )
);
