UPDATE public.system_config
SET value = '[{"key":"id_proof","label":"Government ID proof","required":true},{"key":"address_proof","label":"Address proof","required":false},{"key":"photo","label":"Passport photo","required":false},{"key":"bank_passbook","label":"Bank passbook / cancelled cheque","required":false}]'::jsonb
WHERE key = 'onboarding.required_docs.NR';

UPDATE public.system_config
SET value = '[{"key":"id_proof","label":"Government ID proof","required":true},{"key":"address_proof","label":"Address proof","required":false},{"key":"photo","label":"Passport photo","required":false},{"key":"bank_passbook","label":"Bank passbook / cancelled cheque","required":false},{"key":"pan_card","label":"PAN card","required":false},{"key":"education_certs","label":"Education certificates","required":false},{"key":"prev_experience","label":"Previous experience letters","required":false},{"key":"relieving_letter","label":"Relieving letter","required":false}]'::jsonb
WHERE key = 'onboarding.required_docs.R';