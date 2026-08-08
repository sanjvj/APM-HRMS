CREATE POLICY tasks_dept_leader_delete ON public.tasks FOR DELETE TO authenticated
USING (
  public.has_any_role(auth.uid(), ARRAY['LEADER'::app_role])
  AND department_id IS NOT NULL
  AND department_id = (SELECT business_function_id FROM public.employees WHERE id = public.current_employee_id())
);