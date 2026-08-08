
-- Enums
DO $$ BEGIN CREATE TYPE public.joining_bond_status AS ENUM ('ACTIVE','RELEASED','FORFEITED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.joining_bond_agreement_status AS ENUM ('PENDING','GENERATED','PRINTED','SIGNED','UPLOADED','VERIFIED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.joining_bond_event_type AS ENUM ('CREATED','AGREEMENT_GENERATED','PRINTED','SIGNED','UPLOADED','VERIFIED','RELEASED','FORFEITED','REFUNDED','AMENDED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.hr_letter_type AS ENUM ('JOINING_BOND_AGREEMENT','OFFER','APPOINTMENT','EXPERIENCE','RELIEVING','OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.hr_letter_status AS ENUM ('DRAFT','GENERATED','PRINTED','SIGNED','UPLOADED','VERIFIED','ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.bond_outcome AS ENUM ('NONE','RELEASED','FORFEITED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Helper function
CREATE OR REPLACE FUNCTION public.calc_joining_bond_paise(_monthly_paise bigint, _days int DEFAULT 4, _factor int DEFAULT 2)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN _monthly_paise IS NULL OR _monthly_paise <= 0 THEN 0
              ELSE (floor(_monthly_paise::numeric / 30) * _days * _factor)::bigint END;
$$;

-- joining_bonds
CREATE TABLE public.joining_bonds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  agreement_number text UNIQUE NOT NULL,
  monthly_salary_paise bigint NOT NULL,
  daily_rate_paise bigint NOT NULL,
  multiplier_days int NOT NULL DEFAULT 4,
  multiplier_factor int NOT NULL DEFAULT 2,
  bond_amount_paise bigint NOT NULL,
  policy_type text,
  employee_type text,
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  end_date date,
  status public.joining_bond_status NOT NULL DEFAULT 'ACTIVE',
  agreement_status public.joining_bond_agreement_status NOT NULL DEFAULT 'PENDING',
  signed_date date,
  witness_name text,
  signed_doc_path text,
  refund_conditions jsonb NOT NULL DEFAULT '[]'::jsonb,
  release_conditions jsonb NOT NULL DEFAULT '[]'::jsonb,
  forfeiture_conditions jsonb NOT NULL DEFAULT '[]'::jsonb,
  released_at timestamptz,
  released_by uuid,
  release_reason text,
  forfeited_at timestamptz,
  forfeited_by uuid,
  forfeit_reason text,
  refund_amount_paise bigint NOT NULL DEFAULT 0,
  refund_paid_at timestamptz,
  refund_paid_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE UNIQUE INDEX joining_bonds_active_per_emp ON public.joining_bonds(employee_id) WHERE status = 'ACTIVE';
CREATE INDEX joining_bonds_status_idx ON public.joining_bonds(status);
CREATE INDEX joining_bonds_agreement_status_idx ON public.joining_bonds(agreement_status);
CREATE INDEX joining_bonds_employee_idx ON public.joining_bonds(employee_id);
GRANT SELECT ON public.joining_bonds TO authenticated;
GRANT ALL ON public.joining_bonds TO service_role;
ALTER TABLE public.joining_bonds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Employees view own bond" ON public.joining_bonds FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "Managers view team bonds" ON public.joining_bonds FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "Admins/Exec view all bonds" ON public.joining_bonds FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));

CREATE TRIGGER trg_joining_bonds_updated BEFORE UPDATE ON public.joining_bonds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Agreement number sequence
CREATE SEQUENCE IF NOT EXISTS public.joining_bond_seq START 1;

-- joining_bond_events
CREATE TABLE public.joining_bond_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bond_id uuid NOT NULL REFERENCES public.joining_bonds(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  event_type public.joining_bond_event_type NOT NULL,
  old_status text,
  new_status text,
  actor uuid,
  reason text,
  ip text,
  device text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX joining_bond_events_bond_idx ON public.joining_bond_events(bond_id, created_at DESC);
CREATE INDEX joining_bond_events_employee_idx ON public.joining_bond_events(employee_id, created_at DESC);
GRANT SELECT ON public.joining_bond_events TO authenticated;
GRANT ALL ON public.joining_bond_events TO service_role;
ALTER TABLE public.joining_bond_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Employees view own bond events" ON public.joining_bond_events FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "Managers view team bond events" ON public.joining_bond_events FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "Admins/Exec view all bond events" ON public.joining_bond_events FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));

-- hr_letters
CREATE TABLE public.hr_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  letter_type public.hr_letter_type NOT NULL,
  letter_number text UNIQUE NOT NULL,
  title text NOT NULL,
  body_html text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  pdf_path text,
  signed_path text,
  status public.hr_letter_status NOT NULL DEFAULT 'GENERATED',
  qr_token text UNIQUE,
  linked_bond_id uuid REFERENCES public.joining_bonds(id) ON DELETE SET NULL,
  generated_by uuid,
  signed_at timestamptz,
  verified_at timestamptz,
  verified_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hr_letters_employee_idx ON public.hr_letters(employee_id, created_at DESC);
CREATE INDEX hr_letters_type_idx ON public.hr_letters(letter_type, status);
GRANT SELECT ON public.hr_letters TO authenticated;
GRANT ALL ON public.hr_letters TO service_role;
ALTER TABLE public.hr_letters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Employees view own letters" ON public.hr_letters FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "Managers view team letters" ON public.hr_letters FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "Admins/Exec view all letters" ON public.hr_letters FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));

CREATE TRIGGER trg_hr_letters_updated BEFORE UPDATE ON public.hr_letters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE SEQUENCE IF NOT EXISTS public.hr_letter_seq START 1;

-- Extend salary_settlements
ALTER TABLE public.salary_settlements
  ADD COLUMN IF NOT EXISTS joining_bond_id uuid REFERENCES public.joining_bonds(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS bond_outcome public.bond_outcome NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS bond_amount_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS notice_pay_recovery_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS asset_recovery_paise bigint NOT NULL DEFAULT 0;
