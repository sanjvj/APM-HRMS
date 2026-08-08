
-- =====================================================================
-- KRA Quarterly Goals module (Indian FY quarters, MD-approved revisions)
-- =====================================================================

-- Enum: revision lifecycle
DO $$ BEGIN
  CREATE TYPE public.kra_revision_status AS ENUM ('PENDING','APPROVED','REJECTED','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_current_fy_quarter(_at date DEFAULT NULL)
RETURNS TABLE(fiscal_year int, quarter smallint, quarter_start date, revision_window_end date)
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH src AS (
    SELECT COALESCE(_at, (now() AT TIME ZONE 'Asia/Kolkata')::date) AS d
  ),
  calc AS (
    SELECT
      CASE WHEN EXTRACT(MONTH FROM d)::int >= 4
           THEN EXTRACT(YEAR FROM d)::int
           ELSE EXTRACT(YEAR FROM d)::int - 1 END AS fy,
      CASE
        WHEN EXTRACT(MONTH FROM d)::int BETWEEN 4 AND 6  THEN 1
        WHEN EXTRACT(MONTH FROM d)::int BETWEEN 7 AND 9  THEN 2
        WHEN EXTRACT(MONTH FROM d)::int BETWEEN 10 AND 12 THEN 3
        ELSE 4 END::smallint AS q
    FROM src
  ),
  qs AS (
    SELECT fy, q,
      CASE q
        WHEN 1 THEN make_date(fy, 4, 1)
        WHEN 2 THEN make_date(fy, 7, 1)
        WHEN 3 THEN make_date(fy, 10, 1)
        WHEN 4 THEN make_date(fy + 1, 1, 1)
      END AS qstart
    FROM calc
  )
  SELECT fy, q, qstart, (qstart + 15) FROM qs;
$$;

CREATE OR REPLACE FUNCTION public.fn_quarter_start(_fy int, _q smallint)
RETURNS date LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE _q
    WHEN 1 THEN make_date(_fy, 4, 1)
    WHEN 2 THEN make_date(_fy, 7, 1)
    WHEN 3 THEN make_date(_fy, 10, 1)
    WHEN 4 THEN make_date(_fy + 1, 1, 1)
  END;
$$;

-- ---------------------------------------------------------------------
-- kra_cadre_templates
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kra_cadre_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cadre public.app_role NOT NULL,
  fiscal_year int NOT NULL,
  quarter smallint NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  kra_name text NOT NULL,
  measurement_method text,
  default_target numeric(18,4),
  unit text,
  weight_pct numeric(6,2) NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cadre, fiscal_year, quarter, kra_name)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.kra_cadre_templates TO authenticated;
GRANT ALL ON public.kra_cadre_templates TO service_role;
ALTER TABLE public.kra_cadre_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kra_cadre_templates read all"
  ON public.kra_cadre_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "kra_cadre_templates admin write"
  ON public.kra_cadre_templates FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]));

CREATE TRIGGER trg_kra_ct_updated_at BEFORE UPDATE ON public.kra_cadre_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------
-- kra_revision_log  (declared first so goals trigger can reference it)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kra_revision_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  fiscal_year int NOT NULL,
  quarter smallint NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  justification text NOT NULL,
  old_targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  new_targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  status public.kra_revision_status NOT NULL DEFAULT 'PENDING',
  md_decision_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  md_decision_at timestamptz,
  md_comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_kra_rev_one_approved_per_quarter
  ON public.kra_revision_log(employee_id, fiscal_year, quarter)
  WHERE status = 'APPROVED';
CREATE UNIQUE INDEX IF NOT EXISTS ux_kra_rev_one_pending_per_quarter
  ON public.kra_revision_log(employee_id, fiscal_year, quarter)
  WHERE status = 'PENDING';

GRANT SELECT, INSERT, UPDATE ON public.kra_revision_log TO authenticated;
GRANT ALL ON public.kra_revision_log TO service_role;
ALTER TABLE public.kra_revision_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kra_rev read subtree/self/hr/md"
  ON public.kra_revision_log FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role])
    OR employee_id = public.current_employee_id()
    OR public.is_in_my_subtree(auth.uid(), employee_id)
  );

CREATE POLICY "kra_rev insert by manager"
  ON public.kra_revision_log FOR INSERT TO authenticated
  WITH CHECK (
    requested_by = auth.uid()
    AND status = 'PENDING'
    AND (
      public.has_role(auth.uid(),'MD')
      OR public.is_my_report(auth.uid(), employee_id)
      OR public.is_in_my_subtree(auth.uid(), employee_id)
    )
  );

CREATE POLICY "kra_rev decide by md"
  ON public.kra_revision_log FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'MD'))
  WITH CHECK (public.has_role(auth.uid(),'MD'));

CREATE TRIGGER trg_kra_rev_updated_at BEFORE UPDATE ON public.kra_revision_log
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Revision window guard (15 days from quarter start).
CREATE OR REPLACE FUNCTION public.guard_kra_revision_window()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  win_end date;
  approved_exists boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    win_end := public.fn_quarter_start(NEW.fiscal_year, NEW.quarter) + 15;
    IF CURRENT_DATE > win_end THEN
      RAISE EXCEPTION 'Revision window closed for FY% Q%', NEW.fiscal_year, NEW.quarter
        USING ERRCODE = 'check_violation';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.kra_revision_log
      WHERE employee_id = NEW.employee_id
        AND fiscal_year = NEW.fiscal_year
        AND quarter     = NEW.quarter
        AND status IN ('APPROVED','PENDING')
    ) INTO approved_exists;
    IF approved_exists THEN
      RAISE EXCEPTION 'A revision has already been used or is pending for this quarter'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.justification IS NULL OR length(trim(NEW.justification)) < 20 THEN
      RAISE EXCEPTION 'Justification must be at least 20 characters';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_kra_rev_guard
  BEFORE INSERT ON public.kra_revision_log
  FOR EACH ROW EXECUTE FUNCTION public.guard_kra_revision_window();

-- Notify HR + requester when MD decides.
CREATE OR REPLACE FUNCTION public.notify_on_kra_revision_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  hr_user uuid;
  emp_name text;
BEGIN
  IF TG_OP='UPDATE' AND NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('APPROVED','REJECTED') THEN
    SELECT trim(concat_ws(' ', first_name, last_name)) INTO emp_name
      FROM public.employees WHERE id = NEW.employee_id;

    -- Requester
    IF NEW.requested_by IS NOT NULL THEN
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (NEW.requested_by, 'PERFORMANCE',
        'KRA revision ' || NEW.status::text || ' — ' || COALESCE(emp_name,'employee'),
        'FY' || NEW.fiscal_year || ' Q' || NEW.quarter || COALESCE(' · ' || NEW.md_comment, ''),
        '/performance/kra-goals');
    END IF;

    -- HR fan-out
    FOR hr_user IN SELECT user_id FROM public.user_roles WHERE role='HR'::app_role LOOP
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (hr_user, 'PERFORMANCE',
        'KRA revision ' || NEW.status::text || ' — ' || COALESCE(emp_name,'employee'),
        'FY' || NEW.fiscal_year || ' Q' || NEW.quarter,
        '/performance/kra-goals');
    END LOOP;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_kra_rev_notify
  AFTER UPDATE ON public.kra_revision_log
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_kra_revision_decision();

-- ---------------------------------------------------------------------
-- kra_quarterly_goals
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kra_quarterly_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  fiscal_year int NOT NULL,
  quarter smallint NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  cadre public.app_role,
  kra_name text NOT NULL,
  measurement_method text,
  target_value numeric(18,4),
  unit text,
  weight_pct numeric(6,2) NOT NULL DEFAULT 0 CHECK (weight_pct >= 0 AND weight_pct <= 100),
  source_template_id uuid REFERENCES public.kra_cadre_templates(id) ON DELETE SET NULL,
  revision_id uuid REFERENCES public.kra_revision_log(id) ON DELETE SET NULL,
  set_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  set_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, fiscal_year, quarter, kra_name)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.kra_quarterly_goals TO authenticated;
GRANT ALL ON public.kra_quarterly_goals TO service_role;
ALTER TABLE public.kra_quarterly_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kra_goals read self/subtree/hr/md"
  ON public.kra_quarterly_goals FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role])
    OR employee_id = public.current_employee_id()
    OR public.is_in_my_subtree(auth.uid(), employee_id)
  );

CREATE POLICY "kra_goals write by manager subtree"
  ON public.kra_quarterly_goals FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'MD')
    OR (
      public.has_any_role(auth.uid(), ARRAY['MANAGER'::app_role,'LEADER'::app_role,'SUPERVISOR'::app_role])
      AND (public.is_my_report(auth.uid(), employee_id) OR public.is_in_my_subtree(auth.uid(), employee_id))
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(),'MD')
    OR (
      public.has_any_role(auth.uid(), ARRAY['MANAGER'::app_role,'LEADER'::app_role,'SUPERVISOR'::app_role])
      AND (public.is_my_report(auth.uid(), employee_id) OR public.is_in_my_subtree(auth.uid(), employee_id))
    )
  );

CREATE TRIGGER trg_kra_goals_updated_at BEFORE UPDATE ON public.kra_quarterly_goals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Setup grace: allow edits during first 30 days of the quarter; after that,
-- require an APPROVED revision row for that (employee, fy, q).
CREATE OR REPLACE FUNCTION public.guard_kra_goal_window()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  qstart date;
  has_approved boolean;
BEGIN
  IF public.has_role(auth.uid(),'MD') THEN RETURN NEW; END IF;
  qstart := public.fn_quarter_start(NEW.fiscal_year, NEW.quarter);
  IF CURRENT_DATE <= qstart + 30 THEN
    RETURN NEW;
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM public.kra_revision_log
    WHERE employee_id = NEW.employee_id
      AND fiscal_year = NEW.fiscal_year
      AND quarter     = NEW.quarter
      AND status      = 'APPROVED'
  ) INTO has_approved;
  IF NOT has_approved THEN
    RAISE EXCEPTION 'Goals for FY% Q% are locked after the setup window; request MD-approved revision', NEW.fiscal_year, NEW.quarter
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_kra_goals_window
  BEFORE INSERT OR UPDATE ON public.kra_quarterly_goals
  FOR EACH ROW EXECUTE FUNCTION public.guard_kra_goal_window();

-- Deferred weight-sum validation (must equal 100 per employee/quarter when
-- rows exist). Constraint trigger runs at transaction commit so bulk upserts
-- can rebalance intermediate rows.
CREATE OR REPLACE FUNCTION public.check_kra_goal_weight_sum()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  emp uuid; fy int; q smallint;
  total numeric; cnt int;
BEGIN
  emp := COALESCE(NEW.employee_id, OLD.employee_id);
  fy  := COALESCE(NEW.fiscal_year, OLD.fiscal_year);
  q   := COALESCE(NEW.quarter,     OLD.quarter);
  SELECT COALESCE(SUM(weight_pct),0), COUNT(*) INTO total, cnt
    FROM public.kra_quarterly_goals
   WHERE employee_id = emp AND fiscal_year = fy AND quarter = q;
  IF cnt > 0 AND round(total,2) <> 100 THEN
    RAISE EXCEPTION 'KRA weights for FY% Q% must sum to 100 (got %)', fy, q, total;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER trg_kra_goals_weight_sum
  AFTER INSERT OR UPDATE OR DELETE ON public.kra_quarterly_goals
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.check_kra_goal_weight_sum();

-- ---------------------------------------------------------------------
-- decide_kra_revision — MD-only atomic apply
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.decide_kra_revision(_id uuid, _decision text, _comment text DEFAULT NULL)
RETURNS public.kra_revision_log
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rev public.kra_revision_log;
  item jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(),'MD') THEN
    RAISE EXCEPTION 'Only MD may decide KRA revisions' USING ERRCODE='insufficient_privilege';
  END IF;
  IF _decision NOT IN ('APPROVED','REJECTED') THEN
    RAISE EXCEPTION 'decision must be APPROVED or REJECTED';
  END IF;

  SELECT * INTO rev FROM public.kra_revision_log WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Revision not found'; END IF;
  IF rev.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Revision already %', rev.status;
  END IF;

  UPDATE public.kra_revision_log
     SET status = _decision::public.kra_revision_status,
         md_decision_by = auth.uid(),
         md_decision_at = now(),
         md_comment = _comment
   WHERE id = _id
   RETURNING * INTO rev;

  IF _decision = 'APPROVED' THEN
    -- Replace the current goal set with the new_targets snapshot.
    DELETE FROM public.kra_quarterly_goals
     WHERE employee_id = rev.employee_id
       AND fiscal_year = rev.fiscal_year
       AND quarter     = rev.quarter;

    FOR item IN SELECT * FROM jsonb_array_elements(rev.new_targets) LOOP
      INSERT INTO public.kra_quarterly_goals(
        employee_id, fiscal_year, quarter, cadre,
        kra_name, measurement_method, target_value, unit, weight_pct,
        revision_id, set_by
      ) VALUES (
        rev.employee_id, rev.fiscal_year, rev.quarter,
        NULLIF(item->>'cadre','')::public.app_role,
        item->>'kra_name',
        item->>'measurement_method',
        NULLIF(item->>'target_value','')::numeric,
        item->>'unit',
        COALESCE(NULLIF(item->>'weight_pct','')::numeric, 0),
        rev.id, auth.uid()
      );
    END LOOP;
  END IF;

  INSERT INTO public.audit_logs(actor_user_id, action, entity_type, entity_id, before, after)
  VALUES (auth.uid(),
          'kra_revision.' || lower(_decision),
          'kra_revision_log', rev.id,
          jsonb_build_object('old_targets', rev.old_targets),
          jsonb_build_object('new_targets', rev.new_targets, 'comment', _comment));

  RETURN rev;
END $$;

GRANT EXECUTE ON FUNCTION public.decide_kra_revision(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_current_fy_quarter(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_quarter_start(int, smallint) TO authenticated;
