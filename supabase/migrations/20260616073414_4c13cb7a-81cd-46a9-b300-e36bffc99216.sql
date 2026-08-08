CREATE UNIQUE INDEX IF NOT EXISTS system_config_key_scope_scope_id_uidx
  ON public.system_config (key, scope, scope_id) NULLS NOT DISTINCT;