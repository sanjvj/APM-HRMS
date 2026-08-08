DROP POLICY IF EXISTS duty_roster_select_manager ON public.duty_roster;
CREATE POLICY duty_roster_select_manager ON public.duty_roster
FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'MANAGER'::app_role)
  AND EXISTS (
    SELECT 1 FROM public.employees mgr
    WHERE mgr.user_id = auth.uid()
      AND public.manages_employee_recursive(mgr.id, duty_roster.employee_id)
  )
);