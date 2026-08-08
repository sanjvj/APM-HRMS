-- 1) employee_credentials: keep it fully locked (RLS on, zero policies) and remove
--    any table grants so no client role can reach credential material. Only
--    service_role (edge functions) may read/write it.
REVOKE ALL ON public.employee_credentials FROM anon, authenticated;
GRANT ALL ON public.employee_credentials TO service_role;
COMMENT ON TABLE public.employee_credentials IS
  'Encrypted login passwords/PINs. Service-role only: RLS enabled with no policies and no grants to anon/authenticated. Access exclusively via trusted edge functions.';

-- 2) kra_assignments: replace the blanket USING (true) read policy with scoped access.
DROP POLICY IF EXISTS "kra_assign read for authenticated" ON public.kra_assignments;

CREATE POLICY "kra_assign read scoped"
  ON public.kra_assignments FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role])
    OR (scope_employee_id IS NOT NULL AND scope_employee_id = public.current_employee_id())
    OR (scope_employee_id IS NOT NULL AND public.manages_employee_recursive(auth.uid(), scope_employee_id))
  );

-- 3) system_config: drop MANAGER from the admin read policy (HR/MD only).
--    The separate "auth read enum options" policy still exposes GLOBAL enum_options.* rows
--    to all authenticated users, which the dropdowns rely on.
DROP POLICY IF EXISTS "admin read sysconfig" ON public.system_config;

CREATE POLICY "admin read sysconfig"
  ON public.system_config FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role]));

-- 4) chat_members: the "empty channel" bootstrap branch must only let the channel
--    creator insert themselves. Prevents a stranger self-assigning ADMIN on a
--    freshly created channel they did not create.
DROP POLICY IF EXISTS "admins add members" ON public.chat_members;

CREATE POLICY "admins add members"
  ON public.chat_members FOR INSERT TO authenticated
  WITH CHECK (
    public.is_channel_admin(channel_id, auth.uid())
    OR (
      NOT EXISTS (
        SELECT 1 FROM public.chat_members m WHERE m.channel_id = chat_members.channel_id
      )
      AND user_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.chat_channels c
        WHERE c.id = chat_members.channel_id
          AND c.created_by IS NOT NULL
          AND c.created_by = public.current_employee_id()
      )
    )
  );

-- 5) SECURITY DEFINER hardening.
-- 5a) find_duplicate_face reads the company-wide biometric roster. Restrict to
--     MD/HR or the employee being enrolled.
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
BEGIN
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

-- 5b) get_all_subordinates walks the org tree; only allow callers to walk their own
--     subtree (or MD/HR to walk any).
CREATE OR REPLACE FUNCTION public.get_all_subordinates(_manager_employee_id uuid)
RETURNS TABLE(employee_id uuid, depth integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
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

-- 5c) Privileged definer helpers that are never called from the client and never
--     referenced by RLS policies should not be executable by signed-in users.
REVOKE EXECUTE ON FUNCTION public.count_md() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_or_create_roster_period(date) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.count_md() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_or_create_roster_period(date) TO service_role;