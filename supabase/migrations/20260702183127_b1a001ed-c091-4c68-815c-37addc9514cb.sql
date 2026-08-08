DO $$
DECLARE
  r RECORD;
  cols TEXT;
BEGIN
  FOR r IN
    SELECT c.conrelid::regclass::text AS tbl, c.conname,
           pg_get_constraintdef(c.oid) AS def,
           (SELECT string_agg(quote_ident(a.attname), ',')
              FROM unnest(c.conkey) k
              JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k) AS colnames
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND c.confrelid = 'auth.users'::regclass
      AND c.connamespace = 'public'::regnamespace
      AND pg_get_constraintdef(c.oid) NOT ILIKE '%ON DELETE%'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%s) REFERENCES auth.users(id) ON DELETE SET NULL',
                   r.tbl, r.conname, r.colnames);
  END LOOP;
END $$;