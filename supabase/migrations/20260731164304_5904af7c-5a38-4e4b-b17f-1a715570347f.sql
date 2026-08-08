ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES public.business_functions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS completion integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS url text;

ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_check;
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_completion_check;

UPDATE public.projects SET status = CASE status
  WHEN 'ACTIVE' THEN 'IN_PROGRESS'
  WHEN 'ON_HOLD' THEN 'PAUSED'
  WHEN 'COMPLETED' THEN 'DONE'
  ELSE status END;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_status_check
  CHECK (status IN ('BACKLOG','PLANNING','IN_PROGRESS','PAUSED','DONE','CANCELLED'));

ALTER TABLE public.projects
  ADD CONSTRAINT projects_completion_check
  CHECK (completion >= 0 AND completion <= 100);

CREATE INDEX IF NOT EXISTS projects_department_id_idx ON public.projects(department_id);