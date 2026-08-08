
-- =============================================================
-- ROLE HIERARCHY REWRITE: 6-tier (MD, LEADER, MANAGER, SUPERVISOR, IC, HR)
-- =============================================================

CREATE TEMP TABLE _saved_policies AS
  SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
  FROM pg_policies
  WHERE COALESCE(qual,'') ~ 'app_role|has_role|has_any_role'
     OR COALESCE(with_check,'') ~ 'app_role|has_role|has_any_role';

DROP TRIGGER IF EXISTS trg_guard_last_super_admin_delete ON public.user_roles;
DROP TRIGGER IF EXISTS trg_guard_last_super_admin_update ON public.user_roles;
DROP FUNCTION IF EXISTS public.guard_last_super_admin_delete();
DROP FUNCTION IF EXISTS public.guard_last_super_admin_update();
DROP FUNCTION IF EXISTS public.count_super_admins();

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM _saved_policies LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.has_role(uuid, app_role);
DROP FUNCTION IF EXISTS public.has_any_role(uuid, app_role[]);

-- Drop uniqueness so mapping merges (FULL_ADMIN+VIEW_ONLY_EXEC→HR) don't collide.
ALTER TABLE public.role_permissions DROP CONSTRAINT IF EXISTS role_permissions_role_module_name_key;
ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_role_location_id_key;

ALTER TYPE public.app_role RENAME TO app_role_v1;
CREATE TYPE public.app_role AS ENUM ('MD','LEADER','MANAGER','SUPERVISOR','IC','HR');

ALTER TABLE public.user_roles ALTER COLUMN role TYPE public.app_role USING (
  CASE role::text
    WHEN 'SUPER_ADMIN' THEN 'MD'
    WHEN 'FULL_ADMIN' THEN 'HR'
    WHEN 'VIEW_ONLY_EXEC' THEN 'HR'
    WHEN 'MANAGER' THEN 'MANAGER'
    WHEN 'LEADER' THEN 'LEADER'
    WHEN 'EMPLOYEE' THEN 'IC'
  END::public.app_role
);

ALTER TABLE public.employees ALTER COLUMN intended_role TYPE public.app_role USING (
  CASE intended_role::text
    WHEN 'SUPER_ADMIN' THEN 'MD'
    WHEN 'FULL_ADMIN' THEN 'HR'
    WHEN 'VIEW_ONLY_EXEC' THEN 'HR'
    WHEN 'MANAGER' THEN 'MANAGER'
    WHEN 'LEADER' THEN 'LEADER'
    WHEN 'EMPLOYEE' THEN 'IC'
    ELSE NULL
  END::public.app_role
);

ALTER TABLE public.role_permissions ALTER COLUMN role TYPE public.app_role USING (
  CASE role::text
    WHEN 'SUPER_ADMIN' THEN 'MD'
    WHEN 'FULL_ADMIN' THEN 'HR'
    WHEN 'VIEW_ONLY_EXEC' THEN 'HR'
    WHEN 'MANAGER' THEN 'MANAGER'
    WHEN 'LEADER' THEN 'LEADER'
    WHEN 'EMPLOYEE' THEN 'IC'
  END::public.app_role
);

ALTER TABLE public.helpdesk_categories ALTER COLUMN default_assignee_role TYPE public.app_role USING (
  CASE default_assignee_role::text
    WHEN 'SUPER_ADMIN' THEN 'MD' WHEN 'FULL_ADMIN' THEN 'HR' WHEN 'VIEW_ONLY_EXEC' THEN 'HR'
    WHEN 'MANAGER' THEN 'MANAGER' WHEN 'LEADER' THEN 'LEADER' WHEN 'EMPLOYEE' THEN 'IC'
    ELSE NULL
  END::public.app_role
);

ALTER TABLE public.kra_definitions ALTER COLUMN role TYPE public.app_role USING (
  CASE role::text
    WHEN 'SUPER_ADMIN' THEN 'MD' WHEN 'FULL_ADMIN' THEN 'HR' WHEN 'VIEW_ONLY_EXEC' THEN 'HR'
    WHEN 'MANAGER' THEN 'MANAGER' WHEN 'LEADER' THEN 'LEADER' WHEN 'EMPLOYEE' THEN 'IC'
    ELSE NULL
  END::public.app_role
);

DROP TYPE public.app_role_v1;

-- Manual reassignment
UPDATE public.user_roles SET role='IC' WHERE role <> 'MD';

-- Dedup then reinstate unique constraints
DELETE FROM public.user_roles a USING public.user_roles b
  WHERE a.ctid < b.ctid AND a.user_id=b.user_id AND a.role=b.role
    AND COALESCE(a.location_id::text,'')=COALESCE(b.location_id::text,'');
DELETE FROM public.role_permissions a USING public.role_permissions b
  WHERE a.ctid < b.ctid AND a.role=b.role AND a.module_name=b.module_name;

ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_role_location_id_key UNIQUE (user_id, role, location_id);
ALTER TABLE public.role_permissions ADD CONSTRAINT role_permissions_role_module_name_key UNIQUE (role, module_name);

-- Recreate role helper functions
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role);
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(_user_id uuid, _roles public.app_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=ANY(_roles));
$$;

CREATE OR REPLACE FUNCTION public.tier_of(_role public.app_role)
RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE _role
    WHEN 'MD'::public.app_role THEN 1
    WHEN 'LEADER'::public.app_role THEN 2
    WHEN 'MANAGER'::public.app_role THEN 3
    WHEN 'SUPERVISOR'::public.app_role THEN 4
    WHEN 'IC'::public.app_role THEN 5
    WHEN 'HR'::public.app_role THEN 99
  END;
$$;

CREATE OR REPLACE FUNCTION public.min_tier_for_user(_user_id uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT COALESCE(MIN(public.tier_of(role)), 5)
  FROM public.user_roles
  WHERE user_id=_user_id AND role <> 'HR'::public.app_role;
$$;

CREATE OR REPLACE FUNCTION public.can_review(_reviewer_user uuid, _reviewee_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT
    public.has_role(_reviewer_user,'MD'::public.app_role)
    OR (
      public.min_tier_for_user(_reviewer_user) < 5
      AND public.min_tier_for_user(_reviewer_user) + 1 = public.min_tier_for_user(_reviewee_user)
    );
$$;

CREATE OR REPLACE FUNCTION public.count_md()
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT COUNT(*)::int FROM public.user_roles WHERE role='MD'::public.app_role;
$$;

CREATE OR REPLACE FUNCTION public.guard_last_md_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF OLD.role = 'MD'::public.app_role THEN
    IF (SELECT COUNT(*) FROM public.user_roles WHERE role='MD'::public.app_role) <= 1 THEN
      RAISE EXCEPTION 'Cannot remove the last MD' USING ERRCODE='check_violation';
    END IF;
  END IF;
  RETURN OLD;
END $$;

CREATE OR REPLACE FUNCTION public.guard_last_md_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF OLD.role='MD'::public.app_role AND NEW.role<>'MD'::public.app_role THEN
    IF (SELECT COUNT(*) FROM public.user_roles WHERE role='MD'::public.app_role) <= 1 THEN
      RAISE EXCEPTION 'Cannot downgrade the last MD' USING ERRCODE='check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_guard_last_md_delete BEFORE DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.guard_last_md_delete();
CREATE TRIGGER trg_guard_last_md_update BEFORE UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.guard_last_md_update();

-- Rebuild every saved policy with rewritten role literals.
DO $$
DECLARE
  r record;
  new_qual text;
  new_check text;
  cmd_sql text;
  tgt_roles text;
BEGIN
  FOR r IN SELECT * FROM _saved_policies LOOP
    new_qual := r.qual;
    new_check := r.with_check;
    IF new_qual IS NOT NULL THEN
      new_qual := regexp_replace(new_qual, '''SUPER_ADMIN''', '''MD''', 'g');
      new_qual := regexp_replace(new_qual, '''FULL_ADMIN''', '''HR''', 'g');
      new_qual := regexp_replace(new_qual, '''VIEW_ONLY_EXEC''', '''HR''', 'g');
      new_qual := regexp_replace(new_qual, '''EMPLOYEE''(?=::app_role)', '''IC''', 'g');
    END IF;
    IF new_check IS NOT NULL THEN
      new_check := regexp_replace(new_check, '''SUPER_ADMIN''', '''MD''', 'g');
      new_check := regexp_replace(new_check, '''FULL_ADMIN''', '''HR''', 'g');
      new_check := regexp_replace(new_check, '''VIEW_ONLY_EXEC''', '''HR''', 'g');
      new_check := regexp_replace(new_check, '''EMPLOYEE''(?=::app_role)', '''IC''', 'g');
    END IF;
    cmd_sql := CASE r.cmd
      WHEN 'ALL' THEN 'ALL' WHEN 'SELECT' THEN 'SELECT'
      WHEN 'INSERT' THEN 'INSERT' WHEN 'UPDATE' THEN 'UPDATE' WHEN 'DELETE' THEN 'DELETE'
      ELSE 'ALL'
    END;
    tgt_roles := array_to_string(r.roles, ',');
    IF tgt_roles IS NULL OR length(tgt_roles)=0 THEN tgt_roles := 'public'; END IF;

    EXECUTE format(
      'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s %s %s',
      r.policyname, r.schemaname, r.tablename,
      CASE WHEN r.permissive='PERMISSIVE' THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END,
      cmd_sql, tgt_roles,
      CASE WHEN new_qual IS NOT NULL AND cmd_sql <> 'INSERT' THEN 'USING (' || new_qual || ')' ELSE '' END,
      CASE WHEN new_check IS NOT NULL THEN 'WITH CHECK (' || new_check || ')' ELSE '' END
    );
  END LOOP;
END $$;

-- Reseed role_permissions.
TRUNCATE TABLE public.role_permissions;
INSERT INTO public.role_permissions (role, module_name, permissions) VALUES
  ('MD','employees','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('MD','onboarding','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('MD','attendance','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('MD','payroll','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('MD','leaderboard','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('MD','disciplinary','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('MD','helpdesk','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('HR','employees','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('HR','onboarding','{"view":true,"create":true,"edit":true,"delete":true,"approve":true}'::jsonb),
  ('HR','attendance','{"view":true,"create":true,"edit":true,"delete":false,"approve":true}'::jsonb),
  ('HR','payroll','{"view":true,"create":true,"edit":true,"delete":false,"approve":true}'::jsonb),
  ('HR','leaderboard','{"view":true,"create":true,"edit":true,"delete":false,"approve":true}'::jsonb),
  ('HR','disciplinary','{"view":true,"create":true,"edit":true,"delete":false,"approve":true}'::jsonb),
  ('HR','helpdesk','{"view":true,"create":true,"edit":true,"delete":false,"approve":true}'::jsonb),
  ('LEADER','employees','{"view":true,"create":false,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('LEADER','attendance','{"view":true,"create":false,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('LEADER','payroll','{"view":true,"create":false,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('LEADER','leaderboard','{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('LEADER','disciplinary','{"view":true,"create":true,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('LEADER','helpdesk','{"view":true,"create":true,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('MANAGER','employees','{"view":true,"create":false,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('MANAGER','attendance','{"view":true,"create":false,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('MANAGER','leaderboard','{"view":true,"create":false,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('MANAGER','disciplinary','{"view":true,"create":true,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('MANAGER','helpdesk','{"view":true,"create":true,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('SUPERVISOR','employees','{"view":true,"create":false,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('SUPERVISOR','attendance','{"view":true,"create":false,"edit":false,"delete":false,"approve":true}'::jsonb),
  ('SUPERVISOR','disciplinary','{"view":true,"create":true,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('SUPERVISOR','helpdesk','{"view":true,"create":true,"edit":false,"delete":false,"approve":false}'::jsonb),
  ('IC','helpdesk','{"view":true,"create":true,"edit":false,"delete":false,"approve":false}'::jsonb);
