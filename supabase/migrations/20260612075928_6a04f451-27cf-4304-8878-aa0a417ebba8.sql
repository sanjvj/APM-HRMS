DO $$
DECLARE
  emp_ids uuid[] := ARRAY[
    'aea6ad5b-062c-4b0b-ad5c-b6611f2f08d5'::uuid,
    '00a7470d-a2b6-4804-93ff-fc9ecefb0d81'::uuid,
    '5476ba1d-fb7f-48e3-a689-e2680e54ee98'::uuid,
    '2d2ee314-01da-4e68-9bce-03bfdd4595c6'::uuid,
    '7428e1db-d897-456f-8592-7a7e4541cda2'::uuid
  ];
  user_ids uuid[];
  adv_ids uuid[];
BEGIN
  SELECT array_agg(user_id) INTO user_ids FROM public.employees WHERE id = ANY(emp_ids) AND user_id IS NOT NULL;
  SELECT array_agg(id) INTO adv_ids FROM public.salary_advances WHERE employee_id = ANY(emp_ids);

  UPDATE public.employees SET reporting_manager_id = NULL WHERE reporting_manager_id = ANY(emp_ids);

  DELETE FROM public.attendance_logs WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.late_permissions WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.permission_requests WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.leave_requests WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.leave_balances WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.nr_leave_cycles WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.attendance_fine_state WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.late_fine_state WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.disciplinary_logs WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.leaderboard_scores WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.score_events WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.score_streaks WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.payroll_records WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.employee_payroll_settings WHERE employee_id = ANY(emp_ids);
  IF adv_ids IS NOT NULL THEN
    DELETE FROM public.advance_recoveries WHERE advance_id = ANY(adv_ids);
  END IF;
  DELETE FROM public.salary_advances WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.welfare_fund_entries WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.onboarding_documents WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.onboarding WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.onboarding_video_progress WHERE employee_id = ANY(emp_ids);
  DELETE FROM public.employee_shifts WHERE employee_id = ANY(emp_ids);

  DELETE FROM public.employees WHERE id = ANY(emp_ids);

  IF user_ids IS NOT NULL THEN
    DELETE FROM public.user_roles WHERE user_id = ANY(user_ids);
    DELETE FROM auth.users WHERE id = ANY(user_ids);
  END IF;
END $$;