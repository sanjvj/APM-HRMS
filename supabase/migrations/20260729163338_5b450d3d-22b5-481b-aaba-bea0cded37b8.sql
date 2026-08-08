CREATE OR REPLACE FUNCTION public.get_all_subordinates(_manager_employee_id uuid)
RETURNS TABLE(employee_id uuid, depth integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  is_service boolean := (current_user = 'service_role' OR auth.role() = 'service_role');
BEGIN
  -- Trusted server-side callers (edge functions using the service role) already
  -- enforce their own role checks before calling this helper.
  IF NOT is_service THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NOT (
      public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role])
      OR _manager_employee_id = public.current_employee_id()
      OR public.manages_employee_recursive(auth.uid(), _manager_employee_id)
    ) THEN
      RAISE EXCEPTION 'Not allowed to read this reporting tree'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  RETURN QUERY
  WITH RECURSIVE tree AS (
    SELECT e.id, 1 AS lvl
    FROM public.employees e
    WHERE e.reporting_manager_id = _manager_employee_id
      AND e.is_deleted = false
    UNION
    SELECT e2.id, t.lvl + 1
    FROM public.employees e2
    JOIN tree t ON e2.reporting_manager_id = t.id
    WHERE e2.is_deleted = false
  )
  SELECT t.id, t.lvl FROM tree t;
END
$function$;

-- Same trusted-caller carve-out for the biometric duplicate check, which the
-- kiosk/enrollment edge functions may invoke with the service role.
CREATE OR REPLACE FUNCTION public.find_duplicate_face(
  _employee_id uuid,
  _descriptor double precision[],
  _threshold double precision DEFAULT 0.45
)
RETURNS TABLE(employee_id uuid, employee_code text, full_name text, distance double precision)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  is_service boolean := (current_user = 'service_role' OR auth.role() = 'service_role');
BEGIN
  IF NOT is_service THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NOT (
      public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role])
      OR _employee_id = public.current_employee_id()
    ) THEN
      RAISE EXCEPTION 'Not allowed to run face duplicate checks for this employee'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  RETURN QUERY
  SELECT fd.employee_id,
         e.employee_code,
         trim(concat_ws(' ', e.first_name, e.last_name)) AS full_name,
         public.face_descriptor_distance(_descriptor, fd.descriptor::double precision[]) AS distance
  FROM public.face_descriptors fd
  JOIN public.employees e ON e.id = fd.employee_id
  WHERE fd.employee_id <> _employee_id
    AND public.face_descriptor_distance(_descriptor, fd.descriptor::double precision[]) < _threshold
  ORDER BY distance ASC
  LIMIT 1;
END
$function$;