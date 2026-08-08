
-- =========================================================
-- CONFIG-DRIVEN TABLES
-- =========================================================

-- ---------- ENUMS ----------
CREATE TYPE public.config_scope AS ENUM ('GLOBAL','LOCATION','ROLE');
CREATE TYPE public.payroll_component_type AS ENUM ('EARNING','DEDUCTION');
CREATE TYPE public.payroll_calculation_type AS ENUM ('FIXED','PERCENTAGE','FORMULA');
CREATE TYPE public.shift_template_type AS ENUM ('FIXED','ROTATIONAL','FLEXIBLE','SPLIT','NIGHT');
CREATE TYPE public.integration_service AS ENUM ('ESL','BIOMETRIC','PAYROLL_BANK','WHATSAPP','EMAIL','SMS','OTHER');

-- =========================================================
-- 1. system_config
-- =========================================================
CREATE TABLE public.system_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  scope public.config_scope NOT NULL DEFAULT 'GLOBAL',
  scope_id UUID,                      -- e.g. location_id when scope=LOCATION; role name hash when ROLE (kept generic)
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  -- A given key can exist once per (scope, scope_id) pair
  UNIQUE (key, scope, scope_id)
);
CREATE INDEX idx_system_config_key ON public.system_config(key);
CREATE INDEX idx_system_config_scope ON public.system_config(scope, scope_id);

-- Validation: scope_id must be present for non-GLOBAL scopes, null for GLOBAL
CREATE OR REPLACE FUNCTION public.validate_system_config_scope()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.scope = 'GLOBAL' AND NEW.scope_id IS NOT NULL THEN
    RAISE EXCEPTION 'GLOBAL scope must not have scope_id';
  END IF;
  IF NEW.scope <> 'GLOBAL' AND NEW.scope_id IS NULL THEN
    RAISE EXCEPTION '% scope requires scope_id', NEW.scope;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_system_config_scope_validate
BEFORE INSERT OR UPDATE ON public.system_config
FOR EACH ROW EXECUTE FUNCTION public.validate_system_config_scope();

-- =========================================================
-- 2. payroll_components
-- =========================================================
CREATE TABLE public.payroll_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,                 -- e.g. 'BASIC','HRA','PF','TDS'
  name TEXT NOT NULL,
  type public.payroll_component_type NOT NULL,
  calculation_type public.payroll_calculation_type NOT NULL,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Common shapes:
  --   FIXED:      {"amount_paise": 1500000}
  --   PERCENTAGE: {"of": "BASIC", "percent": 40}
  --   FORMULA:    {"expression": "BASIC * 0.5 + HRA"}
  display_order INTEGER NOT NULL DEFAULT 0,
  is_taxable BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);
CREATE INDEX idx_payroll_components_type ON public.payroll_components(type);
CREATE INDEX idx_payroll_components_active ON public.payroll_components(is_active);

-- =========================================================
-- 3. leave_policies
-- =========================================================
CREATE TABLE public.leave_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_name TEXT NOT NULL UNIQUE,
  leave_type public.leave_type NOT NULL,
  eligibility_days INTEGER NOT NULL DEFAULT 0   -- service days before eligible
    CHECK (eligibility_days >= 0),
  rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Example rules_json:
  -- {
  --   "annual_quota": 12,
  --   "accrual": "MONTHLY",
  --   "accrual_rate": 1,
  --   "carry_forward_max": 6,
  --   "min_notice_days": 2,
  --   "max_consecutive_days": 7,
  --   "requires_attachment_after_days": 3,
  --   "encashable": false,
  --   "applicable_locations": [],
  --   "applicable_designations": []
  -- }
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX idx_leave_policies_type ON public.leave_policies(leave_type);
CREATE INDEX idx_leave_policies_active ON public.leave_policies(is_active);

-- =========================================================
-- 4. shift_templates
-- =========================================================
CREATE TABLE public.shift_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  shift_type public.shift_template_type NOT NULL,
  rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Example rules_json:
  -- {
  --   "start_time": "09:00",
  --   "end_time": "18:00",
  --   "break_minutes": 60,
  --   "grace_minutes": 10,
  --   "half_day_after_minutes": 240,
  --   "week_offs": ["SUN"],
  --   "rotation_pattern": ["MORNING","EVENING","NIGHT"],
  --   "rotation_days": 7,
  --   "applicable_locations": []
  -- }
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);
CREATE INDEX idx_shift_templates_type ON public.shift_templates(shift_type);
CREATE INDEX idx_shift_templates_active ON public.shift_templates(is_active);

-- =========================================================
-- 5. role_permissions
-- =========================================================
CREATE TABLE public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role public.app_role NOT NULL,
  module_name TEXT NOT NULL,                 -- e.g. 'employees','attendance','payroll'
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Example permissions:
  -- {
  --   "view": true,
  --   "create": false,
  --   "edit": false,
  --   "delete": false,
  --   "approve": false,
  --   "export": true,
  --   "scope": "self" | "team" | "all"
  -- }
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (role, module_name)
);
CREATE INDEX idx_role_permissions_role ON public.role_permissions(role);
CREATE INDEX idx_role_permissions_module ON public.role_permissions(module_name);

-- =========================================================
-- 6. appraisal_kra_templates
-- =========================================================
CREATE TABLE public.appraisal_kra_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL,                        -- designation / job role string (free-form, distinct from app_role)
  kra_name TEXT NOT NULL,
  description TEXT,
  weight NUMERIC(5,2) NOT NULL DEFAULT 0
    CHECK (weight >= 0 AND weight <= 100),
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Example config_json:
  -- {
  --   "metric": "tickets_closed",
  --   "target": 50,
  --   "rating_scale": [1,2,3,4,5],
  --   "thresholds": {"1":10,"2":20,"3":30,"4":40,"5":50},
  --   "evidence_required": true
  -- }
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (role, kra_name)
);
CREATE INDEX idx_kra_role ON public.appraisal_kra_templates(role);
CREATE INDEX idx_kra_active ON public.appraisal_kra_templates(is_active);

-- =========================================================
-- 7. integration_config
-- =========================================================
CREATE TABLE public.integration_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_name public.integration_service NOT NULL,
  instance_label TEXT,                       -- e.g. 'Chennai-Plant-ESSL', allows multiple of same service
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Example config_json (kept non-sensitive — store secrets in Edge Function env vars):
  -- {
  --   "endpoint": "https://device.local/api",
  --   "device_serial": "ESSL-XXXX",
  --   "poll_interval_minutes": 15,
  --   "secret_ref": "ESSL_API_KEY"
  -- }
  location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  last_sync_status TEXT,
  last_sync_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE (service_name, instance_label)
);
CREATE INDEX idx_integration_service ON public.integration_config(service_name);
CREATE INDEX idx_integration_active ON public.integration_config(is_active);
CREATE INDEX idx_integration_location ON public.integration_config(location_id);

-- =========================================================
-- updated_at triggers
-- =========================================================
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'system_config','payroll_components','leave_policies','shift_templates',
    'role_permissions','appraisal_kra_templates','integration_config'
  ]) LOOP
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON public.%s
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', t, t);
  END LOOP;
END$$;

-- =========================================================
-- ENABLE RLS
-- =========================================================
ALTER TABLE public.system_config            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_components       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_policies           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_templates          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appraisal_kra_templates  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_config       ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- RLS POLICIES
-- Pattern:
--  - Most config: read by any authenticated user, write only by SUPER_ADMIN/FULL_ADMIN
--  - role_permissions: only SUPER_ADMIN can write (changes the security model itself)
--  - integration_config: read+write only by SUPER_ADMIN/FULL_ADMIN (may contain endpoint/secret refs)
-- =========================================================

-- system_config
CREATE POLICY "auth read sysconfig" ON public.system_config FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write sysconfig" ON public.system_config FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- payroll_components
CREATE POLICY "auth read payroll comp" ON public.payroll_components FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write payroll comp" ON public.payroll_components FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- leave_policies
CREATE POLICY "auth read leave policies" ON public.leave_policies FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write leave policies" ON public.leave_policies FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- shift_templates
CREATE POLICY "auth read shift tmpl" ON public.shift_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write shift tmpl" ON public.shift_templates FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- role_permissions  (super-admin only writes; everyone reads so frontend can hide affordances)
CREATE POLICY "auth read role perms" ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "super write role perms" ON public.role_permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

-- appraisal_kra_templates
CREATE POLICY "auth read kra" ON public.appraisal_kra_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write kra" ON public.appraisal_kra_templates FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));

-- integration_config (admin-only read AND write — may reference secrets / endpoints)
CREATE POLICY "admin read integ" ON public.integration_config FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));
CREATE POLICY "admin write integ" ON public.integration_config FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::public.app_role[]));
