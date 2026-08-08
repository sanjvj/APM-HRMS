
DO $$ BEGIN CREATE TYPE public.salary_payment_mode AS ENUM ('BANK','CASH','BOTH');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.salary_payment_status AS ENUM ('PENDING','PAID','FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.salary_change_status AS ENUM ('PENDING','APPROVED','REJECTED','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.employee_payroll_settings
  ADD COLUMN IF NOT EXISTS payment_mode public.salary_payment_mode NOT NULL DEFAULT 'BANK',
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS account_holder_name text,
  ADD COLUMN IF NOT EXISTS account_number_enc text,
  ADD COLUMN IF NOT EXISTS ifsc_code text,
  ADD COLUMN IF NOT EXISTS bank_branch text,
  ADD COLUMN IF NOT EXISTS bank_amount_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_amount_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_mode_effective_from date,
  ADD COLUMN IF NOT EXISTS payment_mode_notes text;

CREATE TABLE IF NOT EXISTS public.salary_payment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  payroll_record_id uuid REFERENCES public.payroll_records(id) ON DELETE SET NULL,
  period_year int NOT NULL,
  period_month int NOT NULL,
  gross_paise bigint NOT NULL DEFAULT 0,
  net_paise bigint NOT NULL DEFAULT 0,
  bank_paise bigint NOT NULL DEFAULT 0,
  cash_paise bigint NOT NULL DEFAULT 0,
  mode public.salary_payment_mode NOT NULL,
  status public.salary_payment_status NOT NULL DEFAULT 'PENDING',
  paid_at timestamptz, txn_ref text, remarks text, actor uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_payment_history TO authenticated;
GRANT ALL ON public.salary_payment_history TO service_role;
ALTER TABLE public.salary_payment_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sp_history_self_read" ON public.salary_payment_history FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id()
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));
CREATE POLICY "sp_history_admin_manage" ON public.salary_payment_history FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE INDEX IF NOT EXISTS sp_history_emp_period_idx ON public.salary_payment_history (employee_id, period_year DESC, period_month DESC);
CREATE TRIGGER sp_history_updated_at BEFORE UPDATE ON public.salary_payment_history
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.salary_payment_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  field text NOT NULL, old_value jsonb, new_value jsonb,
  reason text, approval_id uuid, actor uuid, ip text, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.salary_payment_audit TO authenticated;
GRANT ALL ON public.salary_payment_audit TO service_role;
ALTER TABLE public.salary_payment_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sp_audit_admin_read" ON public.salary_payment_audit FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));
CREATE POLICY "sp_audit_admin_insert" ON public.salary_payment_audit FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.salary_payment_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  proposed jsonb NOT NULL,
  status public.salary_change_status NOT NULL DEFAULT 'PENDING',
  requested_by uuid, reviewed_by uuid, review_notes text, effective_from date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.salary_payment_change_requests TO authenticated;
GRANT ALL ON public.salary_payment_change_requests TO service_role;
ALTER TABLE public.salary_payment_change_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sp_change_self_read" ON public.salary_payment_change_requests FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id()
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[]));
CREATE POLICY "sp_change_self_insert" ON public.salary_payment_change_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id()
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE POLICY "sp_change_admin_update" ON public.salary_payment_change_requests FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER sp_change_updated_at BEFORE UPDATE ON public.salary_payment_change_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_payment_split()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE latest_net bigint;
BEGIN
  IF NEW.payment_mode = 'BANK' THEN
    NEW.cash_amount_paise := 0;
    NEW.bank_amount_paise := 0;
  ELSIF NEW.payment_mode = 'CASH' THEN
    NEW.bank_amount_paise := 0;
    NEW.cash_amount_paise := 0;
  ELSIF NEW.payment_mode = 'BOTH' THEN
    IF NEW.bank_amount_paise < 0 OR NEW.cash_amount_paise < 0 THEN
      RAISE EXCEPTION 'Bank/Cash amounts cannot be negative';
    END IF;
    IF NEW.bank_amount_paise = 0 AND NEW.cash_amount_paise = 0 THEN
      RAISE EXCEPTION 'BOTH payment mode requires bank amount and/or cash amount';
    END IF;
    SELECT net_paise INTO latest_net FROM public.payroll_records
      WHERE employee_id = NEW.employee_id
      ORDER BY period_year DESC, period_month DESC LIMIT 1;
    IF latest_net IS NOT NULL
       AND (NEW.bank_amount_paise + NEW.cash_amount_paise) <> latest_net THEN
      RAISE EXCEPTION 'Bank + Cash (%) must equal latest net salary (%)',
        NEW.bank_amount_paise + NEW.cash_amount_paise, latest_net;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS eps_validate_payment_split ON public.employee_payroll_settings;
CREATE TRIGGER eps_validate_payment_split
  BEFORE INSERT OR UPDATE ON public.employee_payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.validate_payment_split();

CREATE OR REPLACE FUNCTION public.log_payment_mode_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF OLD.payment_mode IS DISTINCT FROM NEW.payment_mode THEN
    INSERT INTO public.salary_payment_audit(employee_id, field, old_value, new_value, actor)
    VALUES (NEW.employee_id, 'payment_mode', to_jsonb(OLD.payment_mode::text), to_jsonb(NEW.payment_mode::text), actor);
  END IF;
  IF OLD.bank_amount_paise IS DISTINCT FROM NEW.bank_amount_paise THEN
    INSERT INTO public.salary_payment_audit(employee_id, field, old_value, new_value, actor)
    VALUES (NEW.employee_id, 'bank_amount_paise', to_jsonb(OLD.bank_amount_paise), to_jsonb(NEW.bank_amount_paise), actor);
  END IF;
  IF OLD.cash_amount_paise IS DISTINCT FROM NEW.cash_amount_paise THEN
    INSERT INTO public.salary_payment_audit(employee_id, field, old_value, new_value, actor)
    VALUES (NEW.employee_id, 'cash_amount_paise', to_jsonb(OLD.cash_amount_paise), to_jsonb(NEW.cash_amount_paise), actor);
  END IF;
  IF OLD.bank_name IS DISTINCT FROM NEW.bank_name
     OR OLD.account_holder_name IS DISTINCT FROM NEW.account_holder_name
     OR OLD.account_number_enc IS DISTINCT FROM NEW.account_number_enc
     OR OLD.ifsc_code IS DISTINCT FROM NEW.ifsc_code
     OR OLD.bank_branch IS DISTINCT FROM NEW.bank_branch THEN
    INSERT INTO public.salary_payment_audit(employee_id, field, old_value, new_value, actor)
    VALUES (NEW.employee_id, 'bank_details',
      jsonb_build_object('bank_name', OLD.bank_name, 'holder', OLD.account_holder_name, 'ifsc', OLD.ifsc_code, 'branch', OLD.bank_branch),
      jsonb_build_object('bank_name', NEW.bank_name, 'holder', NEW.account_holder_name, 'ifsc', NEW.ifsc_code, 'branch', NEW.bank_branch),
      actor);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS eps_log_payment_mode ON public.employee_payroll_settings;
CREATE TRIGGER eps_log_payment_mode
  AFTER UPDATE ON public.employee_payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.log_payment_mode_changes();
