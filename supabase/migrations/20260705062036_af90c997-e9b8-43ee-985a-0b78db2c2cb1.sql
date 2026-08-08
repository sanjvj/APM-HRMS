
-- 1. Tighten system_config read access
DROP POLICY IF EXISTS "auth read sysconfig" ON public.system_config;

-- Everyone signed in can read only the dropdown option lists needed by forms.
CREATE POLICY "auth read enum options" ON public.system_config
  FOR SELECT
  TO authenticated
  USING (
    scope = 'GLOBAL'
    AND scope_id IS NULL
    AND key LIKE 'enum_options.%'
    AND is_active = true
  );

-- Admins can read everything else.
CREATE POLICY "admin read sysconfig" ON public.system_config
  FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'MD'::app_role)
    OR public.has_role(auth.uid(), 'HR'::app_role)
    OR public.has_role(auth.uid(), 'MANAGER'::app_role)
  );

-- 2. Revoke direct EXECUTE from clients on SECURITY DEFINER functions that
-- are only invoked by triggers. Trigger firing does not depend on caller
-- EXECUTE privilege, so this is safe.
REVOKE EXECUTE ON FUNCTION public.apply_observation_status()          FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.assign_leave_approver()             FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_channel_after_insert()         FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.disciplinary_after_insert()         FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_exit_mark_inactive()             FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_exit_notice_guard()              FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_disciplinary_insert()         FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_employee_user_link()          FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_exit_status_transition()      FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_hr_employee_write()           FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_kra_goal_window()             FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_kra_revision_window()         FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_last_md_delete()              FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_last_md_update()              FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user()                   FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_payment_mode_changes()          FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_statutory_changes()             FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_gate1_on_exit_submit()       FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_hr_on_exit_gate1()           FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_hr_on_leave_decision()       FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_kra_revision_decision()   FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_leave_appeal()            FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_monthly_review_submit()   FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.referral_log_status_change()        FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.stamp_weekoff_approval_type()       FROM PUBLIC, anon, authenticated;
