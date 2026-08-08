
-- ============================================================
-- 1) HR EXCEPTIONS DASHBOARD
-- ============================================================
CREATE TABLE IF NOT EXISTS public.hr_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  flag_type text NOT NULL CHECK (flag_type IN ('CHRONIC_LATE','UNAPPROVED_ABSENCE','OT_OVER_LIMIT','ABSCONDING_RISK')),
  period_start date NOT NULL,
  period_end date NOT NULL,
  days_flagged integer NOT NULL DEFAULT 0,
  metric jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACKNOWLEDGED','RESOLVED')),
  acknowledged_by uuid REFERENCES auth.users(id),
  acknowledged_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, flag_type, period_start)
);

CREATE INDEX IF NOT EXISTS hr_exceptions_status_idx ON public.hr_exceptions(status);
CREATE INDEX IF NOT EXISTS hr_exceptions_employee_idx ON public.hr_exceptions(employee_id);
CREATE INDEX IF NOT EXISTS hr_exceptions_flag_idx ON public.hr_exceptions(flag_type, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_exceptions TO authenticated;
GRANT ALL ON public.hr_exceptions TO service_role;

ALTER TABLE public.hr_exceptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "hr md read exceptions"
  ON public.hr_exceptions FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role]));

CREATE POLICY "hr md acknowledge exceptions"
  ON public.hr_exceptions FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role]));

CREATE TRIGGER hr_exceptions_touch_updated
  BEFORE UPDATE ON public.hr_exceptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 2) OT PRE/RETRO/MD-OVERRIDE APPROVAL TRACKING
-- ============================================================
ALTER TABLE public.weekoff_work_requests
  ADD COLUMN IF NOT EXISTS pre_approved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approval_type text CHECK (approval_type IN ('PRE','RETRO','MD_OVERRIDE')),
  ADD COLUMN IF NOT EXISTS hr_flagged boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.stamp_weekoff_approval_type()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.status = 'APPROVED'
     AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    IF public.has_role(auth.uid(), 'MD'::app_role) THEN
      NEW.approval_type := 'MD_OVERRIDE';
    ELSIF NEW.decided_at::date <= NEW.work_date THEN
      NEW.approval_type := 'PRE';
    ELSE
      NEW.approval_type := 'RETRO';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS weekoff_stamp_approval_type ON public.weekoff_work_requests;
CREATE TRIGGER weekoff_stamp_approval_type
  BEFORE UPDATE ON public.weekoff_work_requests
  FOR EACH ROW EXECUTE FUNCTION public.stamp_weekoff_approval_type();
