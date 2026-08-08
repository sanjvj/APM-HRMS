
-- =============== MONTHLY REVIEWS ===============

CREATE TABLE IF NOT EXISTS public.monthly_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_month text NOT NULL CHECK (review_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  reviewee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  reviewee_tier public.app_role NOT NULL,
  results_score numeric(3,1) CHECK (results_score IS NULL OR (results_score BETWEEN 1 AND 10)),
  skills_score  numeric(3,1) CHECK (skills_score  IS NULL OR (skills_score  BETWEEN 1 AND 10)),
  attitude_score numeric(3,1) CHECK (attitude_score IS NULL OR (attitude_score BETWEEN 1 AND 10)),
  final_score numeric(4,2),
  comments text CHECK (comments IS NULL OR length(comments) <= 300),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted')),
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reviewee_id, review_month)
);

CREATE INDEX IF NOT EXISTS idx_monthly_reviews_reviewer ON public.monthly_reviews(reviewer_id, review_month);
CREATE INDEX IF NOT EXISTS idx_monthly_reviews_reviewee ON public.monthly_reviews(reviewee_id, review_month);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.monthly_reviews TO authenticated;
GRANT ALL ON public.monthly_reviews TO service_role;

ALTER TABLE public.monthly_reviews ENABLE ROW LEVEL SECURITY;

-- Weighted final score helper
CREATE OR REPLACE FUNCTION public.fn_monthly_weighted_score(_tier public.app_role, _r numeric, _s numeric, _a numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT CASE
    WHEN _r IS NULL OR _s IS NULL OR _a IS NULL THEN NULL
    WHEN _tier IN ('MANAGER'::public.app_role,'LEADER'::public.app_role,'MD'::public.app_role)
      THEN round((_r*0.60 + _s*0.25 + _a*0.15)::numeric, 2)
    ELSE round((_r*0.70 + _s*0.20 + _a*0.10)::numeric, 2)
  END;
$$;

-- BEFORE UPDATE: compute final score + stamp submitted_at
CREATE OR REPLACE FUNCTION public.monthly_reviews_before_update()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'submitted' AND (OLD.status IS DISTINCT FROM 'submitted') THEN
    NEW.final_score := public.fn_monthly_weighted_score(NEW.reviewee_tier, NEW.results_score, NEW.skills_score, NEW.attitude_score);
    NEW.submitted_at := COALESCE(NEW.submitted_at, now());
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_monthly_reviews_bu ON public.monthly_reviews;
CREATE TRIGGER trg_monthly_reviews_bu BEFORE UPDATE ON public.monthly_reviews
  FOR EACH ROW EXECUTE FUNCTION public.monthly_reviews_before_update();

-- ===== RLS =====
CREATE POLICY "md all monthly_reviews" ON public.monthly_reviews FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD')) WITH CHECK (public.has_role(auth.uid(),'MD'));

CREATE POLICY "hr read monthly_reviews" ON public.monthly_reviews FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'HR'));

CREATE POLICY "reviewer read monthly_reviews" ON public.monthly_reviews FOR SELECT TO authenticated
  USING (reviewer_id = public.current_employee_id());

CREATE POLICY "reviewer update monthly_reviews" ON public.monthly_reviews FOR UPDATE TO authenticated
  USING (
    reviewer_id = public.current_employee_id()
    AND status = 'pending'
    AND EXTRACT(day FROM (CURRENT_DATE AT TIME ZONE 'Asia/Kolkata')) <= 10
  )
  WITH CHECK (reviewer_id = public.current_employee_id());

CREATE POLICY "reviewee read submitted monthly_reviews" ON public.monthly_reviews FOR SELECT TO authenticated
  USING (reviewee_id = public.current_employee_id() AND status = 'submitted');

-- ===== Notification on submit =====
CREATE OR REPLACE FUNCTION public.notify_on_monthly_review_submit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  reviewee_name text;
  reviewer_name text;
  recipient uuid;
BEGIN
  IF TG_OP='UPDATE' AND NEW.status='submitted' AND OLD.status IS DISTINCT FROM 'submitted' THEN
    SELECT trim(concat_ws(' ', first_name, last_name)) INTO reviewee_name
      FROM public.employees WHERE id = NEW.reviewee_id;
    SELECT trim(concat_ws(' ', first_name, last_name)) INTO reviewer_name
      FROM public.employees WHERE id = NEW.reviewer_id;

    -- HR (all HRs)
    FOR recipient IN SELECT user_id FROM public.user_roles WHERE role='HR'::public.app_role LOOP
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (recipient, 'PERFORMANCE',
        'Monthly review submitted for ' || COALESCE(reviewee_name,'employee'),
        'By ' || COALESCE(reviewer_name,'reviewer') || ' — ' || NEW.review_month,
        '/performance/appraisal/monthly');
    END LOOP;

    -- Leader of the reviewee (walk one up), else MDs
    DECLARE
      leader_user uuid;
      manager_emp uuid;
    BEGIN
      SELECT reporting_manager_id INTO manager_emp FROM public.employees WHERE id = NEW.reviewee_id;
      IF manager_emp IS NOT NULL THEN
        SELECT reporting_manager_id INTO manager_emp FROM public.employees WHERE id = manager_emp;
      END IF;
      IF manager_emp IS NOT NULL THEN
        SELECT user_id INTO leader_user FROM public.employees WHERE id = manager_emp;
      END IF;
      IF leader_user IS NOT NULL THEN
        INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
        VALUES (leader_user, 'PERFORMANCE',
          'Monthly review submitted for ' || COALESCE(reviewee_name,'a team member'),
          'By ' || COALESCE(reviewer_name,'reviewer') || ' — ' || NEW.review_month,
          '/performance/appraisal/monthly');
      ELSE
        FOR recipient IN SELECT user_id FROM public.user_roles WHERE role='MD'::public.app_role LOOP
          INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
          VALUES (recipient, 'PERFORMANCE',
            'Monthly review submitted for ' || COALESCE(reviewee_name,'employee'),
            'By ' || COALESCE(reviewer_name,'reviewer') || ' — ' || NEW.review_month,
            '/performance/appraisal/monthly');
        END LOOP;
      END IF;
    END;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_monthly_review ON public.monthly_reviews;
CREATE TRIGGER trg_notify_monthly_review AFTER UPDATE ON public.monthly_reviews
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_monthly_review_submit();

-- ===== Generator (used by cron + backfill) =====
CREATE OR REPLACE FUNCTION public.generate_monthly_reviews(_review_month text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  target_month text;
  inserted int := 0;
BEGIN
  target_month := COALESCE(
    _review_month,
    to_char((CURRENT_DATE AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM')
  );
  WITH src AS (
    SELECT e.id AS reviewee_id, e.reporting_manager_id AS reviewer_id,
           COALESCE(
             (SELECT ur.role FROM public.user_roles ur
                WHERE ur.user_id = e.user_id
                  AND ur.role <> 'HR'::public.app_role
                ORDER BY public.tier_of(ur.role) ASC
                LIMIT 1),
             'IC'::public.app_role
           ) AS reviewee_tier
    FROM public.employees e
    WHERE e.is_deleted = false
      AND e.reporting_manager_id IS NOT NULL
  )
  INSERT INTO public.monthly_reviews (review_month, reviewee_id, reviewer_id, reviewee_tier)
  SELECT target_month, src.reviewee_id, src.reviewer_id, src.reviewee_tier FROM src
  ON CONFLICT (reviewee_id, review_month) DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END $$;

-- Backfill current month right away
SELECT public.generate_monthly_reviews();

-- Schedule the monthly generator (00:05 IST on the 1st = 18:35 UTC on last day of prev month;
-- we schedule for the 1st in UTC — close enough since we always resolve month via IST inside the fn).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
    PERFORM cron.unschedule('generate_monthly_reviews')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname='generate_monthly_reviews');
    PERFORM cron.schedule(
      'generate_monthly_reviews',
      '5 0 1 * *',
      $CRON$ SELECT public.generate_monthly_reviews(); $CRON$
    );
  END IF;
END $$;
