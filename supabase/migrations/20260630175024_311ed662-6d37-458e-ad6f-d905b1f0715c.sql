
-- Add fine paid tracking to disciplinary_logs
ALTER TABLE public.disciplinary_logs
  ADD COLUMN IF NOT EXISTS fine_paid boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fine_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS fine_paid_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS fine_payment_notes text;

-- Add OUTFLOW source to welfare_source enum (PAYOUT)
DO $$ BEGIN
  ALTER TYPE public.welfare_source ADD VALUE IF NOT EXISTS 'PAYOUT';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Track welfare fund payouts (outflows) as a separate table
CREATE TABLE IF NOT EXISTS public.welfare_fund_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_date date NOT NULL DEFAULT CURRENT_DATE,
  beneficiary_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  beneficiary_name text,
  purpose text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  notes text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.welfare_fund_payouts TO authenticated;
GRANT ALL ON public.welfare_fund_payouts TO service_role;

ALTER TABLE public.welfare_fund_payouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin all welfare payouts" ON public.welfare_fund_payouts
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read welfare payouts" ON public.welfare_fund_payouts
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));

CREATE TRIGGER trg_welfare_payouts_updated BEFORE UPDATE ON public.welfare_fund_payouts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_welfare_payouts_date ON public.welfare_fund_payouts(payout_date);
