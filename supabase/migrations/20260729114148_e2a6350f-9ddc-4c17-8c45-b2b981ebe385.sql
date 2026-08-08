
DROP POLICY IF EXISTS duty_roster_insert_self ON public.duty_roster;
DROP POLICY IF EXISTS duty_roster_select_self ON public.duty_roster;
DROP POLICY IF EXISTS duty_roster_select_manager ON public.duty_roster;

CREATE POLICY duty_roster_insert_self ON public.duty_roster
FOR INSERT TO authenticated
WITH CHECK (
  employee_id = public.employee_id_of_user(auth.uid())
  AND (has_role(auth.uid(), 'SUPERVISOR'::app_role) OR has_role(auth.uid(), 'IC'::app_role))
);

CREATE POLICY duty_roster_select_self ON public.duty_roster
FOR SELECT TO authenticated
USING (employee_id = public.employee_id_of_user(auth.uid()));

CREATE POLICY duty_roster_select_manager ON public.duty_roster
FOR SELECT TO authenticated
USING (
  public.manages_employee_recursive(public.employee_id_of_user(auth.uid()), duty_roster.employee_id)
);

CREATE OR REPLACE FUNCTION public.notify_shift_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recipient uuid;
  v_by text;
BEGIN
  SELECT COALESCE(e.user_id, e.code_login_user_id) INTO v_recipient
  FROM public.employees e WHERE e.id = NEW.employee_id;

  IF v_recipient IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,''))
    INTO v_by FROM public.employees e WHERE e.id = NEW.assigned_by;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, link)
  VALUES (
    v_recipient,
    'SHIFT',
    'Your shift has been updated',
    to_char(NEW.start_time, 'HH24:MI') || '–' || to_char(NEW.end_time, 'HH24:MI')
      || ' for ' || to_char(NEW.period_start, 'DD Mon') || ' → ' || to_char(NEW.period_end, 'DD Mon')
      || COALESCE(NULLIF(', assigned by ' || COALESCE(v_by,''), ', assigned by '), ''),
    '/duty-roster'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_shift_assignment ON public.shift_assignments;
CREATE TRIGGER trg_notify_shift_assignment
AFTER INSERT OR UPDATE OF start_time, end_time, period_start, period_end
ON public.shift_assignments
FOR EACH ROW EXECUTE FUNCTION public.notify_shift_assignment();
