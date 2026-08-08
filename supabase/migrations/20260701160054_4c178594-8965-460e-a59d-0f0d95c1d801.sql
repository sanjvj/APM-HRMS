
-- Enums
DO $$ BEGIN
  CREATE TYPE public.handbook_language AS ENUM ('EN','HI','TA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.handbook_source_kind AS ENUM ('PDF','DOCX');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.handbook_status AS ENUM ('DRAFT','PUBLISHED','ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Versions table
CREATE TABLE IF NOT EXISTS public.handbook_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_label text NOT NULL,
  language public.handbook_language NOT NULL DEFAULT 'EN',
  source_kind public.handbook_source_kind NOT NULL,
  storage_path text NOT NULL,
  html_path text,
  page_count int,
  change_summary text,
  status public.handbook_status NOT NULL DEFAULT 'DRAFT',
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_label, language)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.handbook_versions TO authenticated;
GRANT ALL ON public.handbook_versions TO service_role;
ALTER TABLE public.handbook_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "handbook_versions read published"
  ON public.handbook_versions FOR SELECT TO authenticated
  USING (status = 'PUBLISHED'
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "handbook_versions admin manage"
  ON public.handbook_versions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TRIGGER handbook_versions_touch
  BEFORE UPDATE ON public.handbook_versions
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();

-- Acknowledgements
CREATE TABLE IF NOT EXISTS public.handbook_acknowledgements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.handbook_versions(id) ON DELETE CASCADE,
  language public.handbook_language NOT NULL,
  signed_name text NOT NULL,
  signature_svg text,
  ip_hash text,
  user_agent text,
  signed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, version_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.handbook_acknowledgements TO authenticated;
GRANT ALL ON public.handbook_acknowledgements TO service_role;
ALTER TABLE public.handbook_acknowledgements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "handbook_ack self read"
  ON public.handbook_acknowledgements FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
  );

CREATE POLICY "handbook_ack self insert"
  ON public.handbook_acknowledgements FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

CREATE POLICY "handbook_ack admin manage"
  ON public.handbook_acknowledgements FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE INDEX IF NOT EXISTS idx_handbook_ack_version ON public.handbook_acknowledgements(version_id);
CREATE INDEX IF NOT EXISTS idx_handbook_ack_employee ON public.handbook_acknowledgements(employee_id);

-- Storage bucket policies (bucket created via tool separately)
CREATE POLICY "handbook admin storage read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'handbook'
    AND public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "handbook admin storage write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'handbook'
    AND public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE POLICY "handbook admin storage delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'handbook'
    AND public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
