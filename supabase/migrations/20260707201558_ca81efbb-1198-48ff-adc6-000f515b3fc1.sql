
CREATE TABLE public.duty_roster (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  month date NOT NULL,
  leave_dates date[] NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT duty_roster_month_first_day CHECK (month = date_trunc('month', month)::date),
  CONSTRAINT duty_roster_employee_month_unique UNIQUE (employee_id, month)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.duty_roster TO authenticated;
GRANT ALL ON public.duty_roster TO service_role;

ALTER TABLE public.duty_roster ENABLE ROW LEVEL SECURITY;

-- Validation trigger: exactly 4 unique dates, all within month
CREATE OR REPLACE FUNCTION public.duty_roster_validate()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  d date;
  distinct_count int;
  month_start date := NEW.month;
  month_end date := (NEW.month + INTERVAL '1 month')::date;
BEGIN
  IF NEW.leave_dates IS NULL OR array_length(NEW.leave_dates, 1) <> 4 THEN
    RAISE EXCEPTION 'duty_roster.leave_dates must contain exactly 4 dates';
  END IF;
  SELECT count(DISTINCT x) INTO distinct_count FROM unnest(NEW.leave_dates) AS x;
  IF distinct_count <> 4 THEN
    RAISE EXCEPTION 'duty_roster.leave_dates must be 4 unique dates';
  END IF;
  FOREACH d IN ARRAY NEW.leave_dates LOOP
    IF d < month_start OR d >= month_end THEN
      RAISE EXCEPTION 'duty_roster.leave_dates must all fall within %', to_char(month_start, 'YYYY-MM');
    END IF;
  END LOOP;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_duty_roster_validate
BEFORE INSERT OR UPDATE ON public.duty_roster
FOR EACH ROW EXECUTE FUNCTION public.duty_roster_validate();

-- Policies
CREATE POLICY "duty_roster_select_self"
ON public.duty_roster FOR SELECT
TO authenticated
USING (
  employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
);

CREATE POLICY "duty_roster_select_admin"
ON public.duty_roster FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'MD') OR public.has_role(auth.uid(), 'HR')
);

CREATE POLICY "duty_roster_insert_self"
ON public.duty_roster FOR INSERT
TO authenticated
WITH CHECK (
  employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  AND (
    public.has_role(auth.uid(), 'SUPERVISOR')
    OR public.has_role(auth.uid(), 'IC')
  )
);

CREATE POLICY "duty_roster_admin_write"
ON public.duty_roster FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'MD') OR public.has_role(auth.uid(), 'HR'))
WITH CHECK (public.has_role(auth.uid(), 'MD') OR public.has_role(auth.uid(), 'HR'));
