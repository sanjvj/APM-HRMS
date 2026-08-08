UPDATE public.system_config
SET value = '[
  {"label":"IC","value":"IC","sort":10},
  {"label":"Supervisor","value":"SUPERVISOR","sort":20},
  {"label":"Manager","value":"MANAGER","sort":30},
  {"label":"Leader","value":"LEADER","sort":40},
  {"label":"HR","value":"HR","sort":50},
  {"label":"MD","value":"MD","sort":60}
]'::jsonb
WHERE key = 'enum_options.app_role';