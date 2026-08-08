
-- Enums
DO $$ BEGIN
  CREATE TYPE public.onboarding_status AS ENUM ('NOT_STARTED','IN_PROGRESS','PENDING_APPROVAL','APPROVED','REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.onboarding_doc_status AS ENUM ('PENDING','APPROVED','REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Master onboarding row per employee
CREATE TABLE IF NOT EXISTS public.onboarding (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL UNIQUE,
  status public.onboarding_status NOT NULL DEFAULT 'NOT_STARTED',
  approved_by uuid,
  approved_at timestamptz,
  rejection_reason text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_onboarding_status ON public.onboarding(status);

-- Documents
CREATE TABLE IF NOT EXISTS public.onboarding_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  doc_key text NOT NULL,
  file_path text,
  original_name text,
  mime_type text,
  size_bytes bigint,
  status public.onboarding_doc_status NOT NULL DEFAULT 'PENDING',
  reviewer_id uuid,
  review_comment text,
  reviewed_at timestamptz,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, doc_key)
);
CREATE INDEX IF NOT EXISTS idx_onb_docs_emp ON public.onboarding_documents(employee_id);

-- Video catalog
CREATE TABLE IF NOT EXISTS public.onboarding_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  video_url text NOT NULL,
  quiz jsonb NOT NULL DEFAULT '[]'::jsonb, -- [{q, options:[..], answer:0}]
  pass_score numeric NOT NULL DEFAULT 70,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

-- Video progress per employee
CREATE TABLE IF NOT EXISTS public.onboarding_video_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  video_id uuid NOT NULL,
  watched boolean NOT NULL DEFAULT false,
  score numeric,
  attempts integer NOT NULL DEFAULT 0,
  passed boolean NOT NULL DEFAULT false,
  answers jsonb,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, video_id)
);
CREATE INDEX IF NOT EXISTS idx_onb_vp_emp ON public.onboarding_video_progress(employee_id);

-- Essentials issued
CREATE TABLE IF NOT EXISTS public.onboarding_essentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  item_key text NOT NULL,
  item_label text NOT NULL,
  issued boolean NOT NULL DEFAULT false,
  issued_on date,
  issued_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, item_key)
);
CREATE INDEX IF NOT EXISTS idx_onb_ess_emp ON public.onboarding_essentials(employee_id);

-- Triggers to keep updated_at fresh
DROP TRIGGER IF EXISTS trg_onboarding_updated ON public.onboarding;
CREATE TRIGGER trg_onboarding_updated BEFORE UPDATE ON public.onboarding
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_onb_docs_updated ON public.onboarding_documents;
CREATE TRIGGER trg_onb_docs_updated BEFORE UPDATE ON public.onboarding_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_onb_videos_updated ON public.onboarding_videos;
CREATE TRIGGER trg_onb_videos_updated BEFORE UPDATE ON public.onboarding_videos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_onb_vp_updated ON public.onboarding_video_progress;
CREATE TRIGGER trg_onb_vp_updated BEFORE UPDATE ON public.onboarding_video_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_onb_ess_updated ON public.onboarding_essentials;
CREATE TRIGGER trg_onb_ess_updated BEFORE UPDATE ON public.onboarding_essentials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS
ALTER TABLE public.onboarding ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_video_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_essentials ENABLE ROW LEVEL SECURITY;

-- onboarding
CREATE POLICY "admin all onb" ON public.onboarding FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
CREATE POLICY "exec read onb" ON public.onboarding FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
CREATE POLICY "mgr read onb" ON public.onboarding FOR SELECT TO authenticated
  USING (manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "self read onb" ON public.onboarding FOR SELECT TO authenticated
  USING (employee_id = current_employee_id());
CREATE POLICY "self insert onb" ON public.onboarding FOR INSERT TO authenticated
  WITH CHECK (employee_id = current_employee_id());

-- documents
CREATE POLICY "admin all onb docs" ON public.onboarding_documents FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
CREATE POLICY "exec read onb docs" ON public.onboarding_documents FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
CREATE POLICY "mgr read onb docs" ON public.onboarding_documents FOR SELECT TO authenticated
  USING (manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "self read onb docs" ON public.onboarding_documents FOR SELECT TO authenticated
  USING (employee_id = current_employee_id());
CREATE POLICY "self insert onb docs" ON public.onboarding_documents FOR INSERT TO authenticated
  WITH CHECK (employee_id = current_employee_id());
CREATE POLICY "self update onb docs" ON public.onboarding_documents FOR UPDATE TO authenticated
  USING (employee_id = current_employee_id() AND status <> 'APPROVED'::onboarding_doc_status)
  WITH CHECK (employee_id = current_employee_id());

-- videos catalog (read by all auth, write by admin)
CREATE POLICY "auth read onb videos" ON public.onboarding_videos FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write onb videos" ON public.onboarding_videos FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

-- video progress
CREATE POLICY "admin all onb vp" ON public.onboarding_video_progress FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
CREATE POLICY "exec read onb vp" ON public.onboarding_video_progress FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
CREATE POLICY "mgr read onb vp" ON public.onboarding_video_progress FOR SELECT TO authenticated
  USING (manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "self read onb vp" ON public.onboarding_video_progress FOR SELECT TO authenticated
  USING (employee_id = current_employee_id());
CREATE POLICY "self upsert onb vp" ON public.onboarding_video_progress FOR INSERT TO authenticated
  WITH CHECK (employee_id = current_employee_id());
CREATE POLICY "self update onb vp" ON public.onboarding_video_progress FOR UPDATE TO authenticated
  USING (employee_id = current_employee_id())
  WITH CHECK (employee_id = current_employee_id());

-- essentials
CREATE POLICY "admin all onb ess" ON public.onboarding_essentials FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
CREATE POLICY "exec read onb ess" ON public.onboarding_essentials FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
CREATE POLICY "mgr read onb ess" ON public.onboarding_essentials FOR SELECT TO authenticated
  USING (manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "self read onb ess" ON public.onboarding_essentials FOR SELECT TO authenticated
  USING (employee_id = current_employee_id());

-- Storage bucket for documents (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('onboarding-docs','onboarding-docs', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: users can manage objects in their own auth-uid folder; admins all.
DROP POLICY IF EXISTS "onb docs admin all" ON storage.objects;
CREATE POLICY "onb docs admin all" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'onboarding-docs' AND has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (bucket_id = 'onboarding-docs' AND has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
DROP POLICY IF EXISTS "onb docs self read" ON storage.objects;
CREATE POLICY "onb docs self read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'onboarding-docs' AND auth.uid()::text = (storage.foldername(name))[1]);
DROP POLICY IF EXISTS "onb docs self insert" ON storage.objects;
CREATE POLICY "onb docs self insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'onboarding-docs' AND auth.uid()::text = (storage.foldername(name))[1]);
DROP POLICY IF EXISTS "onb docs self update" ON storage.objects;
CREATE POLICY "onb docs self update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'onboarding-docs' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'onboarding-docs' AND auth.uid()::text = (storage.foldername(name))[1]);
DROP POLICY IF EXISTS "onb docs self delete" ON storage.objects;
CREATE POLICY "onb docs self delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'onboarding-docs' AND auth.uid()::text = (storage.foldername(name))[1]);

-- System config seeds (config-driven required docs and essentials)
INSERT INTO public.system_config (scope, key, value, description, is_active)
SELECT 'GLOBAL', k.key, k.value::jsonb, k.description, true
FROM (VALUES
  ('onboarding.required_docs.NR',
   '[{"key":"id_proof","label":"Government ID proof","required":true},{"key":"address_proof","label":"Address proof","required":true},{"key":"photo","label":"Passport photo","required":true},{"key":"bank_passbook","label":"Bank passbook / cancelled cheque","required":true}]',
   'Required documents for non-roll (NR) employees'),
  ('onboarding.required_docs.R',
   '[{"key":"id_proof","label":"Government ID proof","required":true},{"key":"address_proof","label":"Address proof","required":true},{"key":"photo","label":"Passport photo","required":true},{"key":"bank_passbook","label":"Bank passbook / cancelled cheque","required":true},{"key":"pan_card","label":"PAN card","required":true},{"key":"education_certs","label":"Education certificates","required":true},{"key":"prev_experience","label":"Previous experience letters","required":false},{"key":"relieving_letter","label":"Relieving letter","required":true}]',
   'Required documents for on-roll (R) employees'),
  ('onboarding.essentials.NR',
   '[{"key":"uniform","label":"Uniform"},{"key":"id_card","label":"ID card"},{"key":"locker","label":"Locker access"},{"key":"safety_kit","label":"Safety kit"}]',
   'Essentials issued to NR employees'),
  ('onboarding.essentials.R',
   '[{"key":"id_card","label":"ID card"},{"key":"laptop","label":"Laptop"},{"key":"sim_card","label":"SIM card"},{"key":"email_account","label":"Email account"},{"key":"access_card","label":"Office access card"}]',
   'Essentials issued to R employees'),
  ('onboarding.quiz_pass_score','70','Default minimum percentage to pass an onboarding quiz'),
  ('onboarding.block_message','"Complete onboarding to activate your account"','Message shown when an unapproved employee attempts gated actions')
) AS k(key, value, description)
WHERE NOT EXISTS (SELECT 1 FROM public.system_config sc WHERE sc.scope='GLOBAL' AND sc.key=k.key);

-- Role permissions for the onboarding module
INSERT INTO public.role_permissions (role, module_name, permissions)
SELECT v.role::app_role, 'onboarding', v.perms::jsonb
FROM (VALUES
  ('SUPER_ADMIN',    '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'),
  ('FULL_ADMIN',     '{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'),
  ('VIEW_ONLY_EXEC', '{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'),
  ('MANAGER',        '{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'),
  ('EMPLOYEE',       '{"view":true,"create":true,"edit":true,"delete":false,"approve":false}')
) AS v(role, perms)
WHERE NOT EXISTS (
  SELECT 1 FROM public.role_permissions rp WHERE rp.module_name='onboarding' AND rp.role::text = v.role
);
