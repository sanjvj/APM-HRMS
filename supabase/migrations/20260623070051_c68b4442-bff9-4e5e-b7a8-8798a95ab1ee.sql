
ALTER TABLE public.attendance_logs ADD COLUMN IF NOT EXISTS break_minutes int;

CREATE OR REPLACE FUNCTION public.set_attendance_worked_minutes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Only auto-compute when caller did not supply worked_minutes explicitly.
  -- The face kiosk supplies the exact multi-punch sum; manual entries leave it null
  -- and we fall back to the simple last_out - first_in difference.
  IF NEW.worked_minutes IS NULL THEN
    IF NEW.check_in IS NOT NULL AND NEW.check_out IS NOT NULL THEN
      NEW.worked_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NEW.check_out - NEW.check_in)) / 60)::int);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
