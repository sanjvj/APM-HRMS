UPDATE public.system_config
SET value = '[
  {"sort": 10, "label": "Active",     "value": "ACTIVE"},
  {"sort": 20, "label": "Probation",  "value": "PROBATION"},
  {"sort": 30, "label": "Notice",     "value": "NOTICE"},
  {"sort": 40, "label": "Suspended",  "value": "SUSPENDED"},
  {"sort": 50, "label": "Terminated", "value": "TERMINATED"},
  {"sort": 60, "label": "Exited",     "value": "EXITED"}
]'::jsonb,
    updated_at = now()
WHERE scope = 'GLOBAL' AND key = 'enum_options.employment_status';