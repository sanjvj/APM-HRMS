
CREATE TABLE public.salary_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  action_type text NOT NULL CHECK (action_type IN ('LOCK','FORFEIT')),
  amount_paise bigint NOT NULL DEFAULT 0,
  prior_status text,
  new_status text,
  acted_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX salary_settlements_employee_idx ON public.salary_settlements(employee_id);
CREATE INDEX salary_settlements_created_idx ON public.salary_settlements(created_at DESC);

GRANT SELECT ON public.salary_settlements TO authenticated;
GRANT ALL ON public.salary_settlements TO service_role;

ALTER TABLE public.salary_settlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins & HR can read all settlements"
  ON public.salary_settlements
  FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
  );

CREATE POLICY "Employees can read own settlements"
  ON public.salary_settlements
  FOR SELECT
  TO authenticated
  USING (employee_id = public.current_employee_id());
