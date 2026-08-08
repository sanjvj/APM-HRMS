INSERT INTO public.biometric_devices (serial_number, label, vendor, api_key_hash, api_key_prefix, status, notes)
VALUES (
  'JNP2243800900',
  'eSSL X2008',
  'eSSL',
  encode(digest('8dc1b1a69f270091fcd1c344c842c0cda1117e9f1d0cc499421e19eae5f74c4d', 'sha256'), 'hex'),
  'apm_8dc1b1a6',
  'ACTIVE',
  'Registered via plan; uses ADMS push with ?key= query auth.'
)
ON CONFLICT (serial_number) DO UPDATE SET
  api_key_hash = EXCLUDED.api_key_hash,
  api_key_prefix = EXCLUDED.api_key_prefix,
  status = 'ACTIVE',
  vendor = COALESCE(public.biometric_devices.vendor, EXCLUDED.vendor),
  label = COALESCE(NULLIF(public.biometric_devices.label, ''), EXCLUDED.label);