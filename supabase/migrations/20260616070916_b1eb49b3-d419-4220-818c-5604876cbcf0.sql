UPDATE public.employees e
SET lifecycle_stage = 'ACTIVE'
FROM public.onboarding o
WHERE o.employee_id = e.id
  AND o.status = 'APPROVED'
  AND e.lifecycle_stage IN ('ONBOARDING','TRAINING');