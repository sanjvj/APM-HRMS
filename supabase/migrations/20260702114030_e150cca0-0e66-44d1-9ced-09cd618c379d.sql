
-- disciplinary_logs new columns
ALTER TABLE public.disciplinary_logs
  ADD COLUMN IF NOT EXISTS recommended_by uuid REFERENCES public.employees(id),
  ADD COLUMN IF NOT EXISTS hr_notified_at timestamptz,
  ADD COLUMN IF NOT EXISTS fnf_settlement_id uuid REFERENCES public.salary_settlements(id);

-- score_events.visibility
ALTER TABLE public.score_events
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('public','private'));

UPDATE public.score_events
   SET visibility='public'
 WHERE event_type IN ('APPRECIATION','SAVED_LOSS','GOOGLE_REVIEW','OUTLET_AWARD','CUSTOMER_FEEDBACK','COUPON_REDEMPTION');

DROP POLICY IF EXISTS "public score events readable" ON public.score_events;
CREATE POLICY "public score events readable" ON public.score_events
  FOR SELECT TO authenticated
  USING (visibility = 'public');

-- appreciations new columns
ALTER TABLE public.appreciations
  ADD COLUMN IF NOT EXISTS event_type text NOT NULL DEFAULT 'APPRECIATION'
    CHECK (event_type IN ('APPRECIATION','SAVED_LOSS','GOOGLE_REVIEW','OUTLET_AWARD','CUSTOMER_FEEDBACK','COUPON_REDEMPTION')),
  ADD COLUMN IF NOT EXISTS requires_dual_approval boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS manager_approval_at timestamptz,
  ADD COLUMN IF NOT EXISTS manager_approval_user_id uuid REFERENCES auth.users(id);

UPDATE public.appreciations SET event_type = category
 WHERE category IN ('APPRECIATION','SAVED_LOSS','GOOGLE_REVIEW','OUTLET_AWARD','CUSTOMER_FEEDBACK','COUPON_REDEMPTION')
   AND event_type <> category;

DROP POLICY IF EXISTS "public appreciations readable" ON public.appreciations;
CREATE POLICY "public appreciations readable" ON public.appreciations
  FOR SELECT TO authenticated
  USING (status = 'APPROVED'::public.request_status);

-- Disciplinary RLS rewrite
DROP POLICY IF EXISTS "hr all disc" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "leader manager insert disc" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "leader manager read disc" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "md all disc" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "disc_select_hierarchy" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "disc_insert_hierarchy" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "disc_update_md_hr" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "disc_delete_md" ON public.disciplinary_logs;

CREATE POLICY "disc_select_hierarchy" ON public.disciplinary_logs
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MD','HR']::app_role[])
    OR (
      public.has_role(auth.uid(), 'LEADER'::app_role)
      AND employee_id IN (SELECT employee_id FROM public.get_subtree(auth.uid()))
    )
    OR (
      public.has_role(auth.uid(), 'MANAGER'::app_role)
      AND level IN ('L1'::disciplinary_level,'L2'::disciplinary_level)
      AND employee_id IN (SELECT employee_id FROM public.get_subtree(auth.uid()))
    )
    OR (
      public.has_role(auth.uid(), 'SUPERVISOR'::app_role)
      AND level = 'L1'::disciplinary_level
      AND created_by = auth.uid()
    )
  );

CREATE POLICY "disc_insert_hierarchy" ON public.disciplinary_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(auth.uid(), ARRAY['MD','LEADER','MANAGER','SUPERVISOR']::app_role[])
  );

CREATE POLICY "disc_update_md_hr" ON public.disciplinary_logs
  FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['MD','HR']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MD','HR']::app_role[]));

CREATE POLICY "disc_delete_md" ON public.disciplinary_logs
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'MD'::app_role));

-- BEFORE INSERT guard
CREATE OR REPLACE FUNCTION public.guard_disciplinary_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  actor uuid := auth.uid();
  can_md bool; can_leader bool; can_manager bool; can_supervisor bool;
  in_subtree bool := false;
BEGIN
  IF actor IS NULL THEN RETURN NEW; END IF;
  can_md := public.has_role(actor,'MD'::app_role);
  can_leader := public.has_role(actor,'LEADER'::app_role);
  can_manager := public.has_role(actor,'MANAGER'::app_role);
  can_supervisor := public.has_role(actor,'SUPERVISOR'::app_role);

  IF NOT (can_md OR can_leader OR can_manager OR can_supervisor) THEN
    RAISE EXCEPTION 'You do not have permission to log disciplinary cases' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT can_md THEN
    SELECT EXISTS (SELECT 1 FROM public.get_subtree(actor) s WHERE s.employee_id = NEW.employee_id) INTO in_subtree;
    IF NOT in_subtree THEN
      RAISE EXCEPTION 'Employee is not in your reporting sub-tree' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF NEW.level = 'L2'::disciplinary_level AND NOT (can_manager OR can_leader OR can_md) THEN
    RAISE EXCEPTION 'L2 (Written Memo) requires Manager or higher';
  ELSIF NEW.level = 'L3'::disciplinary_level THEN
    IF NOT (can_leader OR can_md) THEN
      RAISE EXCEPTION 'L3 (Suspension) requires Leader or MD';
    END IF;
    IF NEW.description IS NULL OR length(trim(NEW.description)) < 200 THEN
      RAISE EXCEPTION 'L3 requires a written justification of at least 200 characters';
    END IF;
    IF NEW.recommended_by IS NULL THEN
      RAISE EXCEPTION 'L3 requires a "Recommended by" employee';
    END IF;
  ELSIF NEW.level = 'L4'::disciplinary_level THEN
    IF NOT can_md THEN
      RAISE EXCEPTION 'L4 (Termination) can only be logged by MD';
    END IF;
    IF NEW.description IS NULL OR length(trim(NEW.description)) < 200 THEN
      RAISE EXCEPTION 'L4 requires a written justification of at least 200 characters';
    END IF;
    IF NEW.recommended_by IS NULL THEN
      RAISE EXCEPTION 'L4 requires a "Recommended by" employee';
    END IF;
  END IF;

  IF NEW.severity IS NULL THEN
    NEW.severity := CASE NEW.level
      WHEN 'L1'::disciplinary_level THEN 'VERBAL'::disciplinary_severity
      WHEN 'L2'::disciplinary_level THEN 'WRITTEN'::disciplinary_severity
      WHEN 'L3'::disciplinary_level THEN 'SUSPENSION'::disciplinary_severity
      WHEN 'L4'::disciplinary_level THEN 'TERMINATION'::disciplinary_severity
    END;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_disciplinary_insert ON public.disciplinary_logs;
CREATE TRIGGER trg_guard_disciplinary_insert
  BEFORE INSERT ON public.disciplinary_logs
  FOR EACH ROW EXECUTE FUNCTION public.guard_disciplinary_insert();

-- AFTER INSERT: private employee ticket + L4 F&F automation
CREATE OR REPLACE FUNCTION public.disciplinary_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  emp_user uuid;
  supervisor_emp uuid;
  hr_user uuid;
  new_settlement uuid;
BEGIN
  SELECT reporting_manager_id INTO supervisor_emp FROM public.employees WHERE id = NEW.employee_id;
  SELECT user_id INTO emp_user FROM public.employees WHERE id = NEW.employee_id;

  IF emp_user IS NOT NULL THEN
    INSERT INTO public.helpdesk_tickets(
      raised_by_employee_id, category, subject, description,
      assigned_to_employee_id, created_by, priority, status_code
    ) VALUES (
      NEW.employee_id, 'HR'::ticket_category,
      'A conduct matter has been raised concerning you — please contact your Supervisor',
      'Details are confidential. Please reach out to your Supervisor or HR for context.',
      supervisor_emp, NEW.created_by, 'HIGH'::helpdesk_priority, 'OPEN'
    );
  END IF;

  IF NEW.level = 'L4'::disciplinary_level THEN
    SELECT id INTO new_settlement FROM public.salary_settlements
      WHERE employee_id = NEW.employee_id
        AND notes LIKE '%disciplinary_logs:' || NEW.id::text || '%'
      LIMIT 1;

    IF new_settlement IS NULL THEN
      INSERT INTO public.salary_settlements(
        employee_id, action_type, amount_paise, prior_status, new_status, acted_by, notes
      ) VALUES (
        NEW.employee_id, 'LOCK', 0, 'ACTIVE', 'TERMINATED', NEW.created_by,
        'Auto-opened by L4 termination (disciplinary_logs:' || NEW.id::text || ')'
      ) RETURNING id INTO new_settlement;
    END IF;

    UPDATE public.disciplinary_logs
       SET fnf_settlement_id = new_settlement, hr_notified_at = now()
     WHERE id = NEW.id;

    FOR hr_user IN SELECT user_id FROM public.user_roles WHERE role = 'HR'::app_role LOOP
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (
        hr_user, 'EXIT',
        'L4 Termination logged — initiate F&F',
        'A termination has been logged. Salary lock created; please complete Full & Final settlement.',
        '/exit'
      );
    END LOOP;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_disciplinary_after_insert ON public.disciplinary_logs;
CREATE TRIGGER trg_disciplinary_after_insert
  AFTER INSERT ON public.disciplinary_logs
  FOR EACH ROW EXECUTE FUNCTION public.disciplinary_after_insert();

-- system_config seed (INSERT if missing)
INSERT INTO public.system_config(key, value, scope, is_active)
SELECT k, v::jsonb, 'GLOBAL', true FROM (VALUES
  ('leaderboard.points.google_review','10'),
  ('leaderboard.points.outlet_award','25'),
  ('leaderboard.points.customer_feedback','15'),
  ('leaderboard.points.coupon_redemption','5'),
  ('disciplinary.fine.l4_paise','0')
) AS t(k,v)
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_config c
   WHERE c.key = t.k AND c.scope='GLOBAL' AND c.scope_id IS NULL
);
