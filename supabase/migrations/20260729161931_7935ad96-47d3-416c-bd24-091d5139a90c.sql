DROP POLICY IF EXISTS duty_roster_insert_self ON public.duty_roster;

CREATE POLICY duty_roster_insert_self
ON public.duty_roster
FOR INSERT
TO authenticated
WITH CHECK (
  employee_id = public.employee_id_of_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = duty_roster.employee_id
      AND e.off_preference = 'MONTHLY_LEAVE'
  )
);