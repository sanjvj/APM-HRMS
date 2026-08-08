CREATE OR REPLACE FUNCTION public.face_descriptor_distance(_a double precision[], _b double precision[])
RETURNS double precision
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT sqrt(sum((coalesce(a.v,0) - coalesce(b.v,0)) ^ 2))
  FROM unnest(_a) WITH ORDINALITY AS a(v, i)
  FULL JOIN unnest(_b) WITH ORDINALITY AS b(v, i) ON a.i = b.i;
$$;

CREATE OR REPLACE FUNCTION public.find_duplicate_face(
  _employee_id uuid,
  _descriptor double precision[],
  _threshold double precision DEFAULT 0.45
)
RETURNS TABLE(employee_id uuid, employee_code text, full_name text, distance double precision)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

GRANT EXECUTE ON FUNCTION public.face_descriptor_distance(double precision[], double precision[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.find_duplicate_face(uuid, double precision[], double precision) TO authenticated, service_role;