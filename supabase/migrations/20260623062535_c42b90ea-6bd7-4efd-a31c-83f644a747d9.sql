
-- face_descriptors
CREATE TABLE public.face_descriptors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  descriptor double precision[] NOT NULL,
  photo_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.face_descriptors TO authenticated;
GRANT ALL ON public.face_descriptors TO service_role;
ALTER TABLE public.face_descriptors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "face_descriptors select authenticated"
  ON public.face_descriptors FOR SELECT TO authenticated USING (true);

CREATE POLICY "face_descriptors admins manage all"
  ON public.face_descriptors FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "face_descriptors self insert"
  ON public.face_descriptors FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

CREATE POLICY "face_descriptors self update"
  ON public.face_descriptors FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id())
  WITH CHECK (employee_id = public.current_employee_id());

CREATE POLICY "face_descriptors self delete"
  ON public.face_descriptors FOR DELETE TO authenticated
  USING (employee_id = public.current_employee_id());

CREATE TRIGGER face_descriptors_set_updated_at
  BEFORE UPDATE ON public.face_descriptors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- face_attendance_logs
CREATE TABLE public.face_attendance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  punch_type text NOT NULL CHECK (punch_type IN ('IN','OUT')),
  punched_at timestamptz NOT NULL DEFAULT now(),
  latitude double precision,
  longitude double precision,
  location_label text,
  face_snapshot_path text,
  confidence_score real,
  device_info text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.face_attendance_logs TO authenticated;
GRANT ALL ON public.face_attendance_logs TO service_role;
ALTER TABLE public.face_attendance_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX face_attendance_logs_emp_time_idx
  ON public.face_attendance_logs (employee_id, punched_at DESC);

CREATE POLICY "face_attendance_logs admins select"
  ON public.face_attendance_logs FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));

CREATE POLICY "face_attendance_logs self select"
  ON public.face_attendance_logs FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

CREATE POLICY "face_attendance_logs authenticated insert"
  ON public.face_attendance_logs FOR INSERT TO authenticated
  WITH CHECK (true);

-- Storage RLS: face-photos & face-snapshots are created via tool. Add policies.
CREATE POLICY "face-photos read authenticated"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'face-photos');

CREATE POLICY "face-photos admin write"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'face-photos' AND public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (bucket_id = 'face-photos' AND public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "face-photos self write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'face-photos'
    AND (storage.foldername(name))[1] = public.current_employee_id()::text
  );

CREATE POLICY "face-photos self update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'face-photos'
    AND (storage.foldername(name))[1] = public.current_employee_id()::text
  );

CREATE POLICY "face-snapshots admin read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'face-snapshots'
    AND (
      public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
      OR (storage.foldername(name))[1] = public.current_employee_id()::text
    )
  );

CREATE POLICY "face-snapshots authenticated insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'face-snapshots');
