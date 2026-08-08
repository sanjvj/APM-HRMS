
ALTER TABLE public.attendance_logs ADD COLUMN IF NOT EXISTS worked_minutes int;

CREATE OR REPLACE FUNCTION public.set_attendance_worked_minutes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.check_in IS NOT NULL AND NEW.check_out IS NOT NULL THEN
    NEW.worked_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NEW.check_out - NEW.check_in)) / 60)::int);
  ELSE
    NEW.worked_minutes := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_attendance_worked_minutes ON public.attendance_logs;
CREATE TRIGGER trg_attendance_worked_minutes
BEFORE INSERT OR UPDATE OF check_in, check_out ON public.attendance_logs
FOR EACH ROW EXECUTE FUNCTION public.set_attendance_worked_minutes();

UPDATE public.attendance_logs
SET worked_minutes = GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (check_out - check_in)) / 60)::int)
WHERE check_in IS NOT NULL AND check_out IS NOT NULL;
