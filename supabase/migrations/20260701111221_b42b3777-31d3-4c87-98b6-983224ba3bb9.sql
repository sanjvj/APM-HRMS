
CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS pin_encrypted text,
  ADD COLUMN IF NOT EXISTS login_password_encrypted text,
  ADD COLUMN IF NOT EXISTS login_password_set_at timestamptz,
  ADD COLUMN IF NOT EXISTS login_password_set_by uuid REFERENCES auth.users(id);

-- Hide the encrypted blobs from the Data API entirely; only the edge function
-- (service role) may read/write them.
REVOKE SELECT (pin_encrypted, login_password_encrypted) ON public.employees FROM authenticated;
REVOKE SELECT (pin_encrypted, login_password_encrypted) ON public.employees FROM anon;
REVOKE UPDATE (pin_encrypted, login_password_encrypted) ON public.employees FROM authenticated;
REVOKE UPDATE (pin_encrypted, login_password_encrypted) ON public.employees FROM anon;

-- Symmetric encrypt/decrypt helpers. The key is supplied by the edge function
-- from the CREDENTIAL_VAULT_KEY secret; it never travels through the client.
CREATE OR REPLACE FUNCTION public.vault_encrypt(_plain text, _key text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT CASE
    WHEN _plain IS NULL OR length(_plain) = 0 THEN NULL
    ELSE encode(pgp_sym_encrypt(_plain, _key), 'base64')
  END;
$$;

CREATE OR REPLACE FUNCTION public.vault_decrypt(_cipher text, _key text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT CASE
    WHEN _cipher IS NULL OR length(_cipher) = 0 THEN NULL
    ELSE pgp_sym_decrypt(decode(_cipher, 'base64'), _key)
  END;
$$;

-- Only the service role may call these; PostgREST anon/authenticated cannot.
REVOKE EXECUTE ON FUNCTION public.vault_encrypt(text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.vault_decrypt(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vault_encrypt(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.vault_decrypt(text, text) TO service_role;
