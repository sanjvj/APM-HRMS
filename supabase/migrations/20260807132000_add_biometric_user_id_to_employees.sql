-- Add biometric_user_id column to employees table to map physical device IDs
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS biometric_user_id text NULL;

COMMENT ON COLUMN public.employees.biometric_user_id IS 'Device user ID configured on physical biometric hardware for matching punches at the employee location';
