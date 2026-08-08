
-- Status enums
CREATE TYPE public.biometric_device_status AS ENUM ('ACTIVE','PAUSED','REVOKED');
CREATE TYPE public.biometric_punch_direction AS ENUM ('IN','OUT','UNKNOWN');

-- Devices
CREATE TABLE public.biometric_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_number text NOT NULL UNIQUE,
  label text NOT NULL,
  location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  vendor text,
  api_key_hash text NOT NULL,
  api_key_prefix text NOT NULL,
  status public.biometric_device_status NOT NULL DEFAULT 'ACTIVE',
  last_seen_at timestamptz,
  last_seen_ip text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE INDEX idx_biometric_devices_location ON public.biometric_devices(location_id);
CREATE INDEX idx_biometric_devices_status ON public.biometric_devices(status);

ALTER TABLE public.biometric_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY admin_all_bio_devices ON public.biometric_devices
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE POLICY exec_read_bio_devices ON public.biometric_devices
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));

CREATE TRIGGER trg_bio_devices_updated_at
  BEFORE UPDATE ON public.biometric_devices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Raw punches (append-only audit)
CREATE TABLE public.biometric_punches_raw (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid REFERENCES public.biometric_devices(id) ON DELETE SET NULL,
  serial_number text NOT NULL,
  employee_code text NOT NULL,
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  punch_time timestamptz NOT NULL,
  direction public.biometric_punch_direction NOT NULL DEFAULT 'UNKNOWN',
  raw_payload jsonb,
  processed boolean NOT NULL DEFAULT false,
  process_error text,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_bio_punches_device_time ON public.biometric_punches_raw(device_id, punch_time DESC);
CREATE INDEX idx_bio_punches_employee_time ON public.biometric_punches_raw(employee_id, punch_time DESC);
CREATE INDEX idx_bio_punches_unprocessed ON public.biometric_punches_raw(processed) WHERE processed = false;

ALTER TABLE public.biometric_punches_raw ENABLE ROW LEVEL SECURITY;

CREATE POLICY admin_all_bio_punches ON public.biometric_punches_raw
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE POLICY exec_read_bio_punches ON public.biometric_punches_raw
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
