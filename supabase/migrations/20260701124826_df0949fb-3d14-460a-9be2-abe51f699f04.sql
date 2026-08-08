
-- =========================================================
-- Performance Management foundation
-- =========================================================

-- Enums
DO $$ BEGIN
  CREATE TYPE public.perf_goal_type AS ENUM ('NUMERIC','PERCENTAGE','CURRENCY','BOOLEAN','TEXT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_frequency AS ENUM ('MONTHLY','QUARTERLY','HALF_YEARLY','YEARLY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_kra_status AS ENUM ('ACTIVE','INACTIVE','ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_skill_category AS ENUM ('SKILL','KNOWLEDGE','BEHAVIOUR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_assignment_scope AS ENUM ('EMPLOYEE','DEPARTMENT','ROLE','BRANCH','DESIGNATION','ORG');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_cycle_type AS ENUM ('MONTHLY','QUARTERLY','HALF_YEARLY','ANNUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_cycle_status AS ENUM ('DRAFT','OPEN','LOCKED','CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_stage AS ENUM ('SELF','SUPERVISOR','MANAGER','LEADER','MD','HR','DONE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_review_status AS ENUM ('PENDING','IN_PROGRESS','APPROVED','REJECTED','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_approval_action AS ENUM ('SUBMIT','APPROVE','REJECT','REVISE','REOPEN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.perf_revision_status AS ENUM ('PENDING','APPROVED','REJECTED','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =========================================================
-- perf_config: singleton key/value config (JSONB values)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.perf_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.perf_config TO authenticated;
GRANT ALL ON public.perf_config TO service_role;

ALTER TABLE public.perf_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "perf_config read for authenticated"
  ON public.perf_config FOR SELECT TO authenticated USING (true);

CREATE POLICY "perf_config admin write"
  ON public.perf_config FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TRIGGER trg_perf_config_updated_at BEFORE UPDATE ON public.perf_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- kra_definitions
-- =========================================================
CREATE TABLE IF NOT EXISTS public.kra_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  department_id UUID REFERENCES public.business_functions(id) ON DELETE SET NULL,
  role app_role,
  designation TEXT,
  weightage NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (weightage >= 0 AND weightage <= 100),
  goal_type public.perf_goal_type NOT NULL DEFAULT 'NUMERIC',
  target NUMERIC(18,4),
  min_target NUMERIC(18,4),
  max_target NUMERIC(18,4),
  unit TEXT,
  formula TEXT,
  frequency public.perf_frequency NOT NULL DEFAULT 'MONTHLY',
  status public.perf_kra_status NOT NULL DEFAULT 'ACTIVE',
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  revision_of UUID REFERENCES public.kra_definitions(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.kra_definitions TO authenticated;
GRANT ALL ON public.kra_definitions TO service_role;

ALTER TABLE public.kra_definitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kra_defs read for authenticated"
  ON public.kra_definitions FOR SELECT TO authenticated USING (true);

CREATE POLICY "kra_defs admin write"
  ON public.kra_definitions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE INDEX IF NOT EXISTS idx_kra_defs_status ON public.kra_definitions(status);
CREATE INDEX IF NOT EXISTS idx_kra_defs_dept ON public.kra_definitions(department_id);

CREATE TRIGGER trg_kra_defs_updated_at BEFORE UPDATE ON public.kra_definitions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- kra_assignments
-- =========================================================
CREATE TABLE IF NOT EXISTS public.kra_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kra_id UUID NOT NULL REFERENCES public.kra_definitions(id) ON DELETE CASCADE,
  scope public.perf_assignment_scope NOT NULL,
  scope_ref TEXT,                       -- employee_id / dept_id / role / branch id / designation / null for ORG
  scope_employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
  scope_department_id UUID REFERENCES public.business_functions(id) ON DELETE CASCADE,
  scope_location_id UUID REFERENCES public.locations(id) ON DELETE CASCADE,
  weightage_override NUMERIC(6,2),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.kra_assignments TO authenticated;
GRANT ALL ON public.kra_assignments TO service_role;

ALTER TABLE public.kra_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kra_assign read for authenticated"
  ON public.kra_assignments FOR SELECT TO authenticated USING (true);

CREATE POLICY "kra_assign admin write"
  ON public.kra_assignments FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE INDEX IF NOT EXISTS idx_kra_assign_kra ON public.kra_assignments(kra_id);
CREATE INDEX IF NOT EXISTS idx_kra_assign_emp ON public.kra_assignments(scope_employee_id);
CREATE INDEX IF NOT EXISTS idx_kra_assign_dept ON public.kra_assignments(scope_department_id);

CREATE TRIGGER trg_kra_assign_updated_at BEFORE UPDATE ON public.kra_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- kra_revision_requests
-- =========================================================
CREATE TABLE IF NOT EXISTS public.kra_revision_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kra_id UUID NOT NULL REFERENCES public.kra_definitions(id) ON DELETE CASCADE,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
  old_target NUMERIC(18,4),
  new_target NUMERIC(18,4),
  reason TEXT NOT NULL,
  requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  status public.perf_revision_status NOT NULL DEFAULT 'PENDING',
  effective_from DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.kra_revision_requests TO authenticated;
GRANT ALL ON public.kra_revision_requests TO service_role;

ALTER TABLE public.kra_revision_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kra_rev read for authenticated"
  ON public.kra_revision_requests FOR SELECT TO authenticated USING (true);

CREATE POLICY "kra_rev insert by managers/admins"
  ON public.kra_revision_requests FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','MANAGER','LEADER']::app_role[])
  );

CREATE POLICY "kra_rev admin update"
  ON public.kra_revision_requests FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TRIGGER trg_kra_rev_updated_at BEFORE UPDATE ON public.kra_revision_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- skills_library
-- =========================================================
CREATE TABLE IF NOT EXISTS public.skills_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  category public.perf_skill_category NOT NULL DEFAULT 'SKILL',
  max_score INT NOT NULL DEFAULT 5 CHECK (max_score BETWEEN 1 AND 100),
  weight NUMERIC(6,2) NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(name, category)
);

GRANT SELECT ON public.skills_library TO authenticated;
GRANT ALL ON public.skills_library TO service_role;

ALTER TABLE public.skills_library ENABLE ROW LEVEL SECURITY;

CREATE POLICY "skills read for authenticated"
  ON public.skills_library FOR SELECT TO authenticated USING (true);

CREATE POLICY "skills admin write"
  ON public.skills_library FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TRIGGER trg_skills_updated_at BEFORE UPDATE ON public.skills_library
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- perf_review_cycles
-- =========================================================
CREATE TABLE IF NOT EXISTS public.perf_review_cycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  cycle_type public.perf_cycle_type NOT NULL DEFAULT 'MONTHLY',
  period_year INT NOT NULL,
  period_month INT,               -- null for annual
  period_quarter INT,             -- null when not quarterly
  status public.perf_cycle_status NOT NULL DEFAULT 'DRAFT',
  opened_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  cutoff_day INT NOT NULL DEFAULT 5,
  budget_pct NUMERIC(6,2),        -- MD-selected budget for annual cycles
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(cycle_type, period_year, period_month, period_quarter)
);

GRANT SELECT ON public.perf_review_cycles TO authenticated;
GRANT ALL ON public.perf_review_cycles TO service_role;

ALTER TABLE public.perf_review_cycles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cycles read for authenticated"
  ON public.perf_review_cycles FOR SELECT TO authenticated USING (true);

CREATE POLICY "cycles admin write"
  ON public.perf_review_cycles FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TRIGGER trg_cycles_updated_at BEFORE UPDATE ON public.perf_review_cycles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- perf_reviews
-- =========================================================
CREATE TABLE IF NOT EXISTS public.perf_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES public.perf_review_cycles(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'IC',    -- IC / SUPERVISOR / MANAGER / LEADER (drives weight profile)
  current_stage public.perf_stage NOT NULL DEFAULT 'SELF',
  status public.perf_review_status NOT NULL DEFAULT 'PENDING',
  kra_score NUMERIC(8,2) DEFAULT 0,
  skills_score NUMERIC(8,2) DEFAULT 0,
  knowledge_score NUMERIC(8,2) DEFAULT 0,
  culture_score NUMERIC(8,2) DEFAULT 0,
  attendance_score NUMERIC(8,2) DEFAULT 0,
  discipline_penalty NUMERIC(8,2) DEFAULT 0,
  final_score NUMERIC(8,2) DEFAULT 0,
  rating_band TEXT,
  weight_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  section_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  self_remarks TEXT,
  manager_remarks TEXT,
  hr_remarks TEXT,
  computed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(cycle_id, employee_id)
);

GRANT SELECT, INSERT, UPDATE ON public.perf_reviews TO authenticated;
GRANT ALL ON public.perf_reviews TO service_role;

ALTER TABLE public.perf_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reviews self read"
  ON public.perf_reviews FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.manages_employee_recursive(auth.uid(), employee_id)
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
  );

CREATE POLICY "reviews self insert"
  ON public.perf_reviews FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
  );

CREATE POLICY "reviews mgr/admin update"
  ON public.perf_reviews FOR UPDATE TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.manages_employee_recursive(auth.uid(), employee_id)
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
  )
  WITH CHECK (
    employee_id = public.current_employee_id()
    OR public.manages_employee_recursive(auth.uid(), employee_id)
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
  );

CREATE INDEX IF NOT EXISTS idx_reviews_cycle ON public.perf_reviews(cycle_id);
CREATE INDEX IF NOT EXISTS idx_reviews_employee ON public.perf_reviews(employee_id);
CREATE INDEX IF NOT EXISTS idx_reviews_stage ON public.perf_reviews(current_stage);

CREATE TRIGGER trg_reviews_updated_at BEFORE UPDATE ON public.perf_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- perf_review_kra_scores
-- =========================================================
CREATE TABLE IF NOT EXISTS public.perf_review_kra_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES public.perf_reviews(id) ON DELETE CASCADE,
  kra_id UUID NOT NULL REFERENCES public.kra_definitions(id) ON DELETE RESTRICT,
  weightage NUMERIC(6,2) NOT NULL DEFAULT 0,
  goal NUMERIC(18,4),
  actual NUMERIC(18,4),
  achievement_pct NUMERIC(8,2),
  colour_band TEXT,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(review_id, kra_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.perf_review_kra_scores TO authenticated;
GRANT ALL ON public.perf_review_kra_scores TO service_role;

ALTER TABLE public.perf_review_kra_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kra_scores follow review"
  ON public.perf_review_kra_scores FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.perf_reviews r
      WHERE r.id = review_id
        AND (
          r.employee_id = public.current_employee_id()
          OR public.manages_employee_recursive(auth.uid(), r.employee_id)
          OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.perf_reviews r
      WHERE r.id = review_id
        AND (
          public.manages_employee_recursive(auth.uid(), r.employee_id)
          OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
        )
    )
  );

CREATE TRIGGER trg_kra_scores_updated_at BEFORE UPDATE ON public.perf_review_kra_scores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- perf_review_skill_scores
-- =========================================================
CREATE TABLE IF NOT EXISTS public.perf_review_skill_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES public.perf_reviews(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES public.skills_library(id) ON DELETE RESTRICT,
  category public.perf_skill_category NOT NULL DEFAULT 'SKILL',
  score NUMERIC(6,2) NOT NULL DEFAULT 0,
  max_score INT NOT NULL DEFAULT 5,
  weight NUMERIC(6,2) NOT NULL DEFAULT 1,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(review_id, skill_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.perf_review_skill_scores TO authenticated;
GRANT ALL ON public.perf_review_skill_scores TO service_role;

ALTER TABLE public.perf_review_skill_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "skill_scores follow review"
  ON public.perf_review_skill_scores FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.perf_reviews r
      WHERE r.id = review_id
        AND (
          r.employee_id = public.current_employee_id()
          OR public.manages_employee_recursive(auth.uid(), r.employee_id)
          OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.perf_reviews r
      WHERE r.id = review_id
        AND (
          public.manages_employee_recursive(auth.uid(), r.employee_id)
          OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
        )
    )
  );

CREATE TRIGGER trg_skill_scores_updated_at BEFORE UPDATE ON public.perf_review_skill_scores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- perf_review_approvals
-- =========================================================
CREATE TABLE IF NOT EXISTS public.perf_review_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES public.perf_reviews(id) ON DELETE CASCADE,
  stage public.perf_stage NOT NULL,
  action public.perf_approval_action NOT NULL,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  remarks TEXT,
  acted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.perf_review_approvals TO authenticated;
GRANT ALL ON public.perf_review_approvals TO service_role;

ALTER TABLE public.perf_review_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approvals follow review read"
  ON public.perf_review_approvals FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.perf_reviews r
      WHERE r.id = review_id
        AND (
          r.employee_id = public.current_employee_id()
          OR public.manages_employee_recursive(auth.uid(), r.employee_id)
          OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
        )
    )
  );

CREATE POLICY "approvals insert"
  ON public.perf_review_approvals FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.perf_reviews r
      WHERE r.id = review_id
        AND (
          r.employee_id = public.current_employee_id()
          OR public.manages_employee_recursive(auth.uid(), r.employee_id)
          OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
        )
    )
  );

CREATE INDEX IF NOT EXISTS idx_perf_approvals_review ON public.perf_review_approvals(review_id);

-- =========================================================
-- perf_audit_log
-- =========================================================
CREATE TABLE IF NOT EXISTS public.perf_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity TEXT NOT NULL,          -- 'KRA', 'REVIEW', 'CYCLE', 'CONFIG', 'INCREMENT'
  entity_id UUID,
  action TEXT NOT NULL,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  old_json JSONB,
  new_json JSONB,
  reason TEXT,
  ts TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.perf_audit_log TO authenticated;
GRANT ALL ON public.perf_audit_log TO service_role;

ALTER TABLE public.perf_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit read admin"
  ON public.perf_audit_log FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));

CREATE POLICY "audit insert any authenticated"
  ON public.perf_audit_log FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_perf_audit_entity ON public.perf_audit_log(entity, entity_id);

-- =========================================================
-- Seed default configuration (idempotent)
-- =========================================================
INSERT INTO public.perf_config (key, value, description) VALUES
  ('weightage_profiles', '{
    "IC":         {"kra":75,"skills":15,"culture":10},
    "SUPERVISOR": {"kra":60,"skills":25,"culture":15},
    "MANAGER":    {"kra":60,"skills":25,"culture":15},
    "LEADER":     {"kra":50,"skills":30,"culture":20}
  }'::jsonb, 'KRA/Skills/Culture weight split per tier'),
  ('rating_bands', '[
    {"label":"Outstanding","min":90,"max":100},
    {"label":"Excellent","min":80,"max":89.99},
    {"label":"Very Good","min":70,"max":79.99},
    {"label":"Good","min":60,"max":69.99},
    {"label":"Average","min":50,"max":59.99},
    {"label":"Needs Improvement","min":40,"max":49.99},
    {"label":"Poor","min":0,"max":39.99}
  ]'::jsonb, 'Rating bands for final score'),
  ('kra_colour_bands', '[
    {"label":"Green","min":90,"max":1000},
    {"label":"Yellow","min":75,"max":89.99},
    {"label":"Orange","min":60,"max":74.99},
    {"label":"Red","min":0,"max":59.99}
  ]'::jsonb, 'KRA achievement colour bands'),
  ('increment_budgets', '[
    {"label":"Conservative","pct":5},
    {"label":"Moderate","pct":10},
    {"label":"Growth","pct":15},
    {"label":"Optimistic","pct":20}
  ]'::jsonb, 'Increment budget presets'),
  ('cutoff_day', '5'::jsonb, 'Day of month by which monthly reviews should be submitted'),
  ('attendance_modifier', '{"weight":0.1,"presentPctFloor":50}'::jsonb, 'Attendance influence on final score'),
  ('discipline_modifier', '{"L1":2,"L2":5,"L3":10}'::jsonb, 'Score penalty per disciplinary level')
ON CONFLICT (key) DO NOTHING;
