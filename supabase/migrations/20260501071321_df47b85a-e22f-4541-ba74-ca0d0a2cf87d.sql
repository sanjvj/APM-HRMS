REVOKE EXECUTE ON FUNCTION public.mark_leave_attendance(uuid, date, date) FROM authenticated, anon, public;
GRANT  EXECUTE ON FUNCTION public.mark_leave_attendance(uuid, date, date) TO service_role;