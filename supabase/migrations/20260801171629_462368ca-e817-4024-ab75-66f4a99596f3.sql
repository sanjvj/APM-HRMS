-- 1. Points ledger: scope reads
DROP POLICY IF EXISTS "Signed-in users can read the points ledger" ON public.points_ledger;

CREATE POLICY "points_ledger_self_read" ON public.points_ledger
  FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

CREATE POLICY "points_ledger_manager_read" ON public.points_ledger
  FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

CREATE POLICY "points_ledger_admin_read" ON public.points_ledger
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['MD','HR']::app_role[]));

-- 2. Aggregate-only totals for the leaderboard (no reason/source exposure)
CREATE OR REPLACE FUNCTION public.points_totals(_from date DEFAULT NULL, _to date DEFAULT NULL)
RETURNS TABLE (employee_id uuid, total bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pl.employee_id, SUM(pl.delta)::bigint
  FROM public.points_ledger pl
  WHERE auth.uid() IS NOT NULL
    AND (_from IS NULL OR pl.period_month >= _from)
    AND (_to IS NULL OR pl.period_month < _to)
  GROUP BY pl.employee_id;
$$;

REVOKE ALL ON FUNCTION public.points_totals(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.points_totals(date, date) TO authenticated;

-- 3. Lock down SECURITY DEFINER functions from anonymous/public callers
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon;', r.sig);
  END LOOP;
END $$;

-- 4. Internal-only helpers: not callable by signed-in users
REVOKE ALL ON FUNCTION public.clear_my_must_change_password() FROM authenticated;
REVOKE ALL ON FUNCTION public.is_in_probation(uuid) FROM authenticated;