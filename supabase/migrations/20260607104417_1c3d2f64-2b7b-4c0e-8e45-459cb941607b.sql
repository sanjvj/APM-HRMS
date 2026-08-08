
-- 1) Scope the self-read employees policy to authenticated users only.
DROP POLICY IF EXISTS "self read employee" ON public.employees;
CREATE POLICY "self read employee" ON public.employees
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR code_login_user_id = auth.uid());

-- 2) Allow each employee to read their own attendance logs.
DROP POLICY IF EXISTS "self read attendance" ON public.attendance_logs;
CREATE POLICY "self read attendance" ON public.attendance_logs
  FOR SELECT
  TO authenticated
  USING (employee_id = public.current_employee_id());
