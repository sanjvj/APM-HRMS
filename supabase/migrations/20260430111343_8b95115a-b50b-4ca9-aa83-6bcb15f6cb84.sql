
-- =========================================================
-- SAFEGUARDS: bootstrap, lockout & link integrity
-- =========================================================

-- Count helper (security definer so it can read user_roles regardless of caller)
CREATE OR REPLACE FUNCTION public.count_super_admins()
RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COUNT(*)::int FROM public.user_roles WHERE role = 'SUPER_ADMIN';
$$;
REVOKE EXECUTE ON FUNCTION public.count_super_admins() FROM PUBLIC, anon, authenticated;

-- ---------- Last SUPER_ADMIN guard (DELETE) ----------
CREATE OR REPLACE FUNCTION public.guard_last_super_admin_delete()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.role = 'SUPER_ADMIN' THEN
    IF (SELECT COUNT(*) FROM public.user_roles WHERE role = 'SUPER_ADMIN') <= 1 THEN
      RAISE EXCEPTION 'Cannot remove the last SUPER_ADMIN'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_guard_last_super_admin_delete
BEFORE DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.guard_last_super_admin_delete();

-- ---------- Last SUPER_ADMIN guard (UPDATE — role downgrade) ----------
CREATE OR REPLACE FUNCTION public.guard_last_super_admin_update()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.role = 'SUPER_ADMIN' AND NEW.role <> 'SUPER_ADMIN' THEN
    IF (SELECT COUNT(*) FROM public.user_roles WHERE role = 'SUPER_ADMIN') <= 1 THEN
      RAISE EXCEPTION 'Cannot downgrade the last SUPER_ADMIN'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_last_super_admin_update
BEFORE UPDATE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.guard_last_super_admin_update();

-- ---------- Employee ↔ Auth user link integrity ----------
-- The schema already enforces UNIQUE on employees.user_id, so a given auth.users row
-- can only be linked to one employee row. Add a guard to prevent re-linking on UPDATE
-- by anyone other than admins (admin policy on employees already governs writes; this
-- is belt-and-suspenders for the case where admin tooling itself misbehaves).
CREATE OR REPLACE FUNCTION public.guard_employee_user_link()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Block changing user_id from a non-null value to a different non-null value silently.
  IF TG_OP = 'UPDATE'
     AND OLD.user_id IS NOT NULL
     AND NEW.user_id IS NOT NULL
     AND OLD.user_id <> NEW.user_id THEN
    RAISE EXCEPTION 'employees.user_id cannot be re-linked from % to %; unlink first', OLD.user_id, NEW.user_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_employee_user_link
BEFORE UPDATE ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.guard_employee_user_link();
