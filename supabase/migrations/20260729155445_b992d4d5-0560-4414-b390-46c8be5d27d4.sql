REVOKE EXECUTE ON FUNCTION public.appraisals_sync_state() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_shift_assignment() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_code_login_role() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_monthly_reviews(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_exit_checklist(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.recompute_employee_appraisal_state(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_assign_exit_gate1(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_exit_clearance_pct(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_exit_earned_salary_paise(uuid, date, date, bigint) FROM anon, authenticated;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
      AND has_function_privilege('anon', p.oid, 'execute')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', r.sig);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "helpdesk_bucket_write" ON storage.objects;
CREATE POLICY "helpdesk_bucket_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'helpdesk'
    AND owner = auth.uid()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "referral resumes upload" ON storage.objects;
CREATE POLICY "referral resumes upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'referral-resumes'
    AND owner = auth.uid()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );