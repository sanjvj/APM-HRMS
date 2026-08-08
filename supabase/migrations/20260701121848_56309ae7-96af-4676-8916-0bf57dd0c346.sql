
CREATE TABLE IF NOT EXISTS public.weekoff_work_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  work_date DATE NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','CANCELLED')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  manager_id UUID REFERENCES public.employees(id),
  decided_at TIMESTAMPTZ,
  decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, work_date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekoff_work_requests TO authenticated;
GRANT ALL ON public.weekoff_work_requests TO service_role;

ALTER TABLE public.weekoff_work_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wowr select"
  ON public.weekoff_work_requests FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.manages_employee_recursive(auth.uid(), employee_id)
    OR public.has_any_role(auth.uid(), ARRAY['FULL_ADMIN','SUPER_ADMIN']::app_role[])
  );

CREATE POLICY "wowr insert"
  ON public.weekoff_work_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

CREATE POLICY "wowr update"
  ON public.weekoff_work_requests FOR UPDATE TO authenticated
  USING (
    (employee_id = public.current_employee_id() AND status = 'PENDING')
    OR public.manages_employee_recursive(auth.uid(), employee_id)
    OR public.has_any_role(auth.uid(), ARRAY['FULL_ADMIN','SUPER_ADMIN']::app_role[])
  );

CREATE POLICY "wowr delete"
  ON public.weekoff_work_requests FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['FULL_ADMIN','SUPER_ADMIN']::app_role[]));

CREATE TRIGGER weekoff_work_requests_updated_at
  BEFORE UPDATE ON public.weekoff_work_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.payroll_records
  ADD COLUMN IF NOT EXISTS extra_weekoff_days INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS extra_weekoff_paise BIGINT NOT NULL DEFAULT 0;
