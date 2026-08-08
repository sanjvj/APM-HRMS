-- 1. Dedupe: keep the most recently updated row per (key, scope, scope_id-with-null-bucket)
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY key, scope, COALESCE(scope_id::text, '__null__')
           ORDER BY updated_at DESC, id DESC
         ) AS rn
  FROM public.system_config
)
DELETE FROM public.system_config sc
USING ranked
WHERE sc.id = ranked.id AND ranked.rn > 1;

-- 2. Replace the broken unique constraint with partial unique indexes that handle NULL scope_id.
ALTER TABLE public.system_config
  DROP CONSTRAINT IF EXISTS system_config_key_scope_scope_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS system_config_key_scope_global_uidx
  ON public.system_config (key, scope)
  WHERE scope_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS system_config_key_scope_scoped_uidx
  ON public.system_config (key, scope, scope_id)
  WHERE scope_id IS NOT NULL;