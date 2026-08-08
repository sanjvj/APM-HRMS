DROP POLICY IF EXISTS "Employees read their own points" ON public.points_ledger;
CREATE POLICY "Signed-in users can read the points ledger"
ON public.points_ledger FOR SELECT TO authenticated USING (true);

SELECT cron.schedule(
  'roster-scheduler-hourly',
  '10 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://dvgyupnkkddiajtpjwme.supabase.co/functions/v1/roster-scheduler',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{"source": "cron"}'::jsonb
  );
  $$
);