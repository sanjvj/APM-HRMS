
-- ========== ENUMS ==========
DO $$ BEGIN
  CREATE TYPE public.helpdesk_priority AS ENUM ('LOW','MEDIUM','HIGH','CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.helpdesk_approval_gate AS ENUM ('MANAGER','HR','DEPT_HEAD','FINANCE','IT','ADMIN','PAYROLL','MD');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.helpdesk_approval_status AS ENUM ('PENDING','APPROVED','REJECTED','SKIPPED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.helpdesk_event_type AS ENUM (
    'CREATED','ASSIGNED','STATUS_CHANGED','COMMENT','INTERNAL_NOTE','ATTACHMENT',
    'APPROVAL_REQUESTED','APPROVED','REJECTED','ESCALATED','REOPENED','RATED','SLA_BREACHED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ========== SUPPORT TABLES ==========
CREATE TABLE IF NOT EXISTS public.helpdesk_statuses (
  code text PRIMARY KEY,
  label text NOT NULL,
  color text NOT NULL DEFAULT 'slate',
  sort_order int NOT NULL DEFAULT 0,
  is_terminal boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.helpdesk_statuses TO authenticated;
GRANT ALL ON public.helpdesk_statuses TO service_role;
ALTER TABLE public.helpdesk_statuses ENABLE ROW LEVEL SECURITY;
CREATE POLICY hs_read ON public.helpdesk_statuses FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.helpdesk_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  parent_id uuid REFERENCES public.helpdesk_categories(id) ON DELETE CASCADE,
  department text,
  default_priority public.helpdesk_priority NOT NULL DEFAULT 'MEDIUM',
  default_assignee_role public.app_role,
  sla_response_min int NOT NULL DEFAULT 240,
  sla_resolution_min int NOT NULL DEFAULT 2880,
  sla_escalation_min int NOT NULL DEFAULT 1440,
  requires_two_gate boolean NOT NULL DEFAULT false,
  is_exit_category boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hdcat_parent ON public.helpdesk_categories(parent_id);
GRANT SELECT ON public.helpdesk_categories TO authenticated;
GRANT ALL ON public.helpdesk_categories TO service_role;
ALTER TABLE public.helpdesk_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY hc_read ON public.helpdesk_categories FOR SELECT TO authenticated USING (active OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE POLICY hc_write ON public.helpdesk_categories FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER trg_hdcat_upd BEFORE UPDATE ON public.helpdesk_categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.helpdesk_sla_policies (
  priority public.helpdesk_priority PRIMARY KEY,
  response_min int NOT NULL,
  resolution_min int NOT NULL,
  escalation_min int NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.helpdesk_sla_policies TO authenticated;
GRANT ALL ON public.helpdesk_sla_policies TO service_role;
ALTER TABLE public.helpdesk_sla_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY hsla_read ON public.helpdesk_sla_policies FOR SELECT TO authenticated USING (true);
CREATE POLICY hsla_write ON public.helpdesk_sla_policies FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

-- ========== EXTEND helpdesk_tickets ==========
ALTER TABLE public.helpdesk_tickets
  ADD COLUMN IF NOT EXISTS ticket_code text UNIQUE,
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.helpdesk_categories(id),
  ADD COLUMN IF NOT EXISTS subcategory_id uuid REFERENCES public.helpdesk_categories(id),
  ADD COLUMN IF NOT EXISTS priority public.helpdesk_priority NOT NULL DEFAULT 'MEDIUM',
  ADD COLUMN IF NOT EXISTS status_code text REFERENCES public.helpdesk_statuses(code) DEFAULT 'OPEN',
  ADD COLUMN IF NOT EXISTS assigned_to_user_id uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS assigned_department text,
  ADD COLUMN IF NOT EXISTS branch_location_id uuid REFERENCES public.locations(id),
  ADD COLUMN IF NOT EXISTS sla_first_response_by timestamptz,
  ADD COLUMN IF NOT EXISTS sla_resolution_by timestamptz,
  ADD COLUMN IF NOT EXISTS first_response_at timestamptz,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz,
  ADD COLUMN IF NOT EXISTS sla_breached boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS escalation_level int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS escalated_at timestamptz,
  ADD COLUMN IF NOT EXISTS rating int CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
  ADD COLUMN IF NOT EXISTS rating_feedback text,
  ADD COLUMN IF NOT EXISTS is_exit_ticket boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reopened_count int NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_ht_status ON public.helpdesk_tickets(status_code);
CREATE INDEX IF NOT EXISTS idx_ht_assignee ON public.helpdesk_tickets(assigned_to_user_id);
CREATE INDEX IF NOT EXISTS idx_ht_raised ON public.helpdesk_tickets(raised_by_employee_id);
CREATE INDEX IF NOT EXISTS idx_ht_category ON public.helpdesk_tickets(category_id);

-- Ticket code sequence and generator
CREATE SEQUENCE IF NOT EXISTS public.helpdesk_ticket_seq START 1;
CREATE OR REPLACE FUNCTION public.helpdesk_generate_code()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.ticket_code IS NULL OR length(trim(NEW.ticket_code)) = 0 THEN
    NEW.ticket_code := 'HD-' || to_char(now(), 'YYYY') || '-' ||
      lpad(nextval('public.helpdesk_ticket_seq')::text, 6, '0');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_hd_code ON public.helpdesk_tickets;
CREATE TRIGGER trg_hd_code BEFORE INSERT ON public.helpdesk_tickets
  FOR EACH ROW EXECUTE FUNCTION public.helpdesk_generate_code();

-- ========== COMMENTS ==========
CREATE TABLE IF NOT EXISTS public.helpdesk_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.helpdesk_tickets(id) ON DELETE CASCADE,
  author_user_id uuid REFERENCES auth.users(id),
  body text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hdc_ticket ON public.helpdesk_comments(ticket_id);
GRANT SELECT, INSERT ON public.helpdesk_comments TO authenticated;
GRANT ALL ON public.helpdesk_comments TO service_role;
ALTER TABLE public.helpdesk_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY hdc_read ON public.helpdesk_comments FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.helpdesk_tickets t
    JOIN public.employees e ON e.id = t.raised_by_employee_id
    WHERE t.id = ticket_id AND (
      e.user_id = auth.uid()
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
      OR public.manages_employee_recursive(auth.uid(), e.id)
      OR t.assigned_to_user_id = auth.uid()
    )
  )
  AND (
    NOT is_internal
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC','MANAGER','LEADER']::app_role[])
  )
);
CREATE POLICY hdc_insert ON public.helpdesk_comments FOR INSERT TO authenticated
  WITH CHECK (
    author_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.helpdesk_tickets t
      JOIN public.employees e ON e.id = t.raised_by_employee_id
      WHERE t.id = ticket_id AND (
        e.user_id = auth.uid()
        OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
        OR public.manages_employee_recursive(auth.uid(), e.id)
        OR t.assigned_to_user_id = auth.uid()
      )
    )
    AND (
      NOT is_internal
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','MANAGER','LEADER']::app_role[])
    )
  );

-- ========== ATTACHMENTS ==========
CREATE TABLE IF NOT EXISTS public.helpdesk_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.helpdesk_tickets(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  filename text NOT NULL,
  mime text,
  size_bytes bigint,
  uploaded_by uuid REFERENCES auth.users(id),
  is_internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hda_ticket ON public.helpdesk_attachments(ticket_id);
GRANT SELECT, INSERT ON public.helpdesk_attachments TO authenticated;
GRANT ALL ON public.helpdesk_attachments TO service_role;
ALTER TABLE public.helpdesk_attachments ENABLE ROW LEVEL SECURITY;
CREATE POLICY hda_read ON public.helpdesk_attachments FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.helpdesk_tickets t
    JOIN public.employees e ON e.id = t.raised_by_employee_id
    WHERE t.id = ticket_id AND (
      e.user_id = auth.uid()
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
      OR public.manages_employee_recursive(auth.uid(), e.id)
      OR t.assigned_to_user_id = auth.uid()
    )
  )
);
CREATE POLICY hda_insert ON public.helpdesk_attachments FOR INSERT TO authenticated WITH CHECK (uploaded_by = auth.uid());

-- ========== EVENTS / TIMELINE ==========
CREATE TABLE IF NOT EXISTS public.helpdesk_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.helpdesk_tickets(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id),
  event_type public.helpdesk_event_type NOT NULL,
  from_value text,
  to_value text,
  note text,
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hde_ticket ON public.helpdesk_events(ticket_id);
GRANT SELECT ON public.helpdesk_events TO authenticated;
GRANT ALL ON public.helpdesk_events TO service_role;
ALTER TABLE public.helpdesk_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY hde_read ON public.helpdesk_events FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.helpdesk_tickets t
    JOIN public.employees e ON e.id = t.raised_by_employee_id
    WHERE t.id = ticket_id AND (
      e.user_id = auth.uid()
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
      OR public.manages_employee_recursive(auth.uid(), e.id)
      OR t.assigned_to_user_id = auth.uid()
    )
  )
);

-- ========== APPROVALS ==========
CREATE TABLE IF NOT EXISTS public.helpdesk_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.helpdesk_tickets(id) ON DELETE CASCADE,
  gate public.helpdesk_approval_gate NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  approver_user_id uuid REFERENCES auth.users(id),
  status public.helpdesk_approval_status NOT NULL DEFAULT 'PENDING',
  decided_at timestamptz,
  remarks text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hdap_ticket ON public.helpdesk_approvals(ticket_id);
GRANT SELECT, UPDATE ON public.helpdesk_approvals TO authenticated;
GRANT ALL ON public.helpdesk_approvals TO service_role;
ALTER TABLE public.helpdesk_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY hdap_read ON public.helpdesk_approvals FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.helpdesk_tickets t
    JOIN public.employees e ON e.id = t.raised_by_employee_id
    WHERE t.id = ticket_id AND (
      e.user_id = auth.uid()
      OR approver_user_id = auth.uid()
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
      OR public.manages_employee_recursive(auth.uid(), e.id)
    )
  )
);

-- ========== RATINGS ==========
CREATE TABLE IF NOT EXISTS public.helpdesk_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL UNIQUE REFERENCES public.helpdesk_tickets(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id),
  score int NOT NULL CHECK (score BETWEEN 1 AND 5),
  feedback text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.helpdesk_ratings TO authenticated;
GRANT ALL ON public.helpdesk_ratings TO service_role;
ALTER TABLE public.helpdesk_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY hdr_read ON public.helpdesk_ratings FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_id AND e.user_id = auth.uid())
  OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
);
CREATE POLICY hdr_insert ON public.helpdesk_ratings FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_id AND e.user_id = auth.uid())
);

-- ========== SEED STATUSES ==========
INSERT INTO public.helpdesk_statuses(code, label, color, sort_order, is_terminal) VALUES
  ('OPEN','Open','blue',10,false),
  ('ASSIGNED','Assigned','indigo',20,false),
  ('IN_PROGRESS','In progress','amber',30,false),
  ('WAITING_EMPLOYEE','Waiting on employee','orange',40,false),
  ('WAITING_MANAGER','Waiting on manager','purple',50,false),
  ('MANAGER_APPROVED','Manager approved','violet',55,false),
  ('WAITING_HR','Waiting on HR','purple',60,false),
  ('HR_APPROVED','HR approved','teal',65,false),
  ('ESCALATED','Escalated','red',70,false),
  ('RESOLVED','Resolved','emerald',80,false),
  ('CLOSED','Closed','slate',90,true),
  ('REJECTED','Rejected','rose',95,true),
  ('CANCELLED','Cancelled','stone',96,true),
  ('REOPENED','Reopened','sky',35,false)
ON CONFLICT (code) DO NOTHING;

-- ========== SEED SLA POLICIES ==========
INSERT INTO public.helpdesk_sla_policies(priority, response_min, resolution_min, escalation_min) VALUES
  ('LOW', 480, 5760, 2880),
  ('MEDIUM', 240, 2880, 1440),
  ('HIGH', 120, 1440, 720),
  ('CRITICAL', 30, 480, 240)
ON CONFLICT (priority) DO NOTHING;

-- ========== SEED CATEGORIES ==========
DO $seed$
DECLARE
  hr_id uuid; pr_id uuid; it_id uuid; ad_id uuid; fn_id uuid; ex_id uuid; gn_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.helpdesk_categories WHERE parent_id IS NULL) THEN
    RETURN;
  END IF;

  INSERT INTO public.helpdesk_categories(name, department, requires_two_gate, is_exit_category, sort_order)
    VALUES ('HR','HR',false,false,10) RETURNING id INTO hr_id;
  INSERT INTO public.helpdesk_categories(name, department, sort_order)
    VALUES ('Payroll','PAYROLL',20) RETURNING id INTO pr_id;
  INSERT INTO public.helpdesk_categories(name, department, sort_order)
    VALUES ('IT','IT',30) RETURNING id INTO it_id;
  INSERT INTO public.helpdesk_categories(name, department, sort_order)
    VALUES ('Admin','ADMIN',40) RETURNING id INTO ad_id;
  INSERT INTO public.helpdesk_categories(name, department, sort_order)
    VALUES ('Finance','FINANCE',50) RETURNING id INTO fn_id;
  INSERT INTO public.helpdesk_categories(name, department, requires_two_gate, is_exit_category, sort_order, sla_response_min, sla_resolution_min)
    VALUES ('Exit','HR',true,true,60, 1440, 10080) RETURNING id INTO ex_id;
  INSERT INTO public.helpdesk_categories(name, department, sort_order)
    VALUES ('General','HR',70) RETURNING id INTO gn_id;

  INSERT INTO public.helpdesk_categories(name, parent_id, department) VALUES
    ('Attendance correction', hr_id, 'HR'),
    ('Leave request', hr_id, 'HR'),
    ('Leave correction', hr_id, 'HR'),
    ('Shift change', hr_id, 'HR'),
    ('Salary query', hr_id, 'HR'),
    ('Payroll correction', hr_id, 'HR'),
    ('Salary advance', hr_id, 'HR'),
    ('Joining bond query', hr_id, 'HR'),
    ('Welfare fund request', hr_id, 'HR'),
    ('Employee transfer', hr_id, 'HR'),
    ('Promotion request', hr_id, 'HR'),

    ('Payslip request', pr_id, 'PAYROLL'),
    ('Bonus query', pr_id, 'PAYROLL'),
    ('Incentive query', pr_id, 'PAYROLL'),
    ('PF query', pr_id, 'PAYROLL'),
    ('ESI query', pr_id, 'PAYROLL'),
    ('Tax query', pr_id, 'PAYROLL'),
    ('Salary calculation', pr_id, 'PAYROLL'),

    ('Laptop issue', it_id, 'IT'),
    ('Email issue', it_id, 'IT'),
    ('Software installation', it_id, 'IT'),
    ('Internet issue', it_id, 'IT'),
    ('Password reset', it_id, 'IT'),
    ('Printer issue', it_id, 'IT'),

    ('Uniform', ad_id, 'ADMIN'),
    ('ID card', ad_id, 'ADMIN'),
    ('Access card', ad_id, 'ADMIN'),
    ('Locker', ad_id, 'ADMIN'),
    ('Hostel', ad_id, 'ADMIN'),
    ('Accommodation', ad_id, 'ADMIN'),
    ('Transport', ad_id, 'ADMIN'),

    ('Reimbursement', fn_id, 'FINANCE'),
    ('Cash advance', fn_id, 'FINANCE'),
    ('Vendor payment', fn_id, 'FINANCE'),
    ('Expense claim', fn_id, 'FINANCE'),

    ('Resignation', ex_id, 'HR'),
    ('Exit clearance', ex_id, 'HR'),
    ('Asset return', ex_id, 'HR'),
    ('Experience letter', ex_id, 'HR'),
    ('Full & final settlement', ex_id, 'HR'),
    ('Relieving letter', ex_id, 'HR'),

    ('Complaint', gn_id, 'HR'),
    ('Suggestion', gn_id, 'HR'),
    ('Appreciation', gn_id, 'HR'),
    ('Policy clarification', gn_id, 'HR');

  -- Propagate exit + two-gate flag to Exit subcategories
  UPDATE public.helpdesk_categories SET requires_two_gate = true, is_exit_category = true,
    sla_response_min = 1440, sla_resolution_min = 10080
    WHERE parent_id = ex_id;
END $seed$;
