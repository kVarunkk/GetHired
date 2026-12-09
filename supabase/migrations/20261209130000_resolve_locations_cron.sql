-- Schedules the job-location resolver (plan/location-matching). It translates
-- the locations of new and changed active jobs into place ids and countries,
-- 200 jobs a run. Every 5 minutes keeps new jobs from waiting long; the
-- route's 60 second limit bounds a run.
--
-- Created inactive until the app with the route is deployed; turn it on with
--   select cron.alter_job(jobid, active := true) from cron.job
--    where jobname = 'resolve-locations';
do $$
declare
  existing_job_id bigint;
  new_job_id bigint;
begin
  if not exists (
    select 1 from vault.decrypted_secrets where name = 'internal_secret'
  ) then
    raise exception 'Internal secret not found in vault.';
  end if;

  select jobid into existing_job_id
    from cron.job
   where jobname = 'resolve-locations';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  new_job_id := cron.schedule(
    'resolve-locations',
    '*/5 * * * *',
    $worker$
      select net.http_get(
        url := 'https://gethired.devhub.co.in/api/updates/jobs/resolve-locations',
        headers := jsonb_build_object(
          'X-Internal-Secret',
          (select decrypted_secret from vault.decrypted_secrets where name = 'internal_secret')
        ),
        timeout_milliseconds := 60000
      );
    $worker$
  );

  perform cron.alter_job(job_id := new_job_id, active := false);
end;
$$;
