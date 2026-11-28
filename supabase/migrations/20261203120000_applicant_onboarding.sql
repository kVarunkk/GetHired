-- Saved onboarding progress and the applicant's phone number
-- (plan/onboarding/feature-onboarding-completion-spec.md, OBT-020; migration A).
--
-- - applicant_onboarding holds the half-finished profile. It isn't in
--   user_info: the candidate directory shows rows that aren't `filled`,
--   salary_currency there has a default, and the user can write that table.
-- - applicant_contacts holds the optional phone number. It isn't in user_info
--   either: companies that can read an applicant's row there could read every
--   column of it.
-- - Both are readable by their own user only, and written only with the
--   service role. No company can read them.
-- - complete_applicant_onboarding keeps its signature (OB-CON-003). It reads
--   `_surface`, `phone` and `phone_country` from p_profile, marks the first
--   completion and clears the draft. Its result gains `first_completion` and
--   `row_created` (nothing had been saved before this call).
--
-- Everything here is additive, so the deployed applicant code keeps working.
-- The 5-credit bonus and the free parses come in a later migration.

-- ------------------------------------------------------- applicant_onboarding

create table if not exists public.applicant_onboarding (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Partial profile in user_info column names, plus phone and phone_country.
  draft jsonb not null default '{}'::jsonb check (jsonb_typeof(draft) = 'object'),
  -- Draft keys still holding an unconfirmed resume suggestion.
  suggested text[] not null default '{}',
  resume_id uuid references public.resumes (id) on delete set null,
  free_parses_used smallint not null default 0 check (free_parses_used >= 0),
  bonus_eligible boolean not null default true,
  bonus_granted_at timestamptz,
  completed_at timestamptz,
  completed_surface text check (completed_surface in ('form', 'agent', 'mcp')),
  -- The reminder email's send limit (OB-REQ-084).
  reminders_sent smallint not null default 0 check (reminders_sent >= 0),
  last_reminder_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.applicant_onboarding is
  'Saved applicant onboarding progress. Own row readable; written only with the service role.';

create index if not exists applicant_onboarding_resume_id_idx
  on public.applicant_onboarding (resume_id) where resume_id is not null;

alter table public.applicant_onboarding enable row level security;

revoke all on table public.applicant_onboarding from anon, authenticated;
grant select on table public.applicant_onboarding to authenticated;
grant all on table public.applicant_onboarding to service_role;

drop policy if exists "Users can read their own onboarding" on public.applicant_onboarding;
create policy "Users can read their own onboarding"
  on public.applicant_onboarding for select to authenticated
  using ((select auth.uid()) = user_id);

-- ------------------------------------------------------- applicant_contacts

create table if not exists public.applicant_contacts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The full number with its dial code, e.g. +919876543210.
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- ISO 3166-1 alpha-2, to restore the dial code dropdown.
  phone_country text check (phone_country ~ '^[A-Z]{2}$'),
  -- Nothing verifies numbers yet; any change to the number clears it.
  phone_verified_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.applicant_contacts is
  'The applicant''s optional phone number. Own row readable; written only with the service role. Never readable by companies.';

alter table public.applicant_contacts enable row level security;

revoke all on table public.applicant_contacts from anon, authenticated;
grant select on table public.applicant_contacts to authenticated;
grant all on table public.applicant_contacts to service_role;

drop policy if exists "Users can read their own contact" on public.applicant_contacts;
create policy "Users can read their own contact"
  on public.applicant_contacts for select to authenticated
  using ((select auth.uid()) = user_id);

-- ------------------------------------------------------------------ backfill

-- Everyone already onboarded gets no bonus later (OB-REQ-004).
insert into public.applicant_onboarding (user_id, bonus_eligible)
select i.user_id, false
  from public.user_info i
  join auth.users u on u.id = i.user_id
 where i.filled
on conflict (user_id) do nothing;

-- --------------------------------------------------------------- completion

-- As in 20261110140000_matching_started_at.sql, plus the onboarding row and
-- the phone number.
create or replace function public.complete_applicant_onboarding(
  p_user_id uuid,
  p_resume_id uuid,
  p_profile jsonb,
  p_email text,
  p_should_parse boolean,
  p_stale_seconds integer default 900
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.user_info;
  v_running boolean;
  v_was_filled boolean;
  v_first boolean;
  v_input jsonb := coalesce(p_profile, '{}'::jsonb);
  v_surface text;
  v_phone text;
  v_country text;
  v_rows integer;
  v_created boolean;
begin
  -- SEC-010: only the user's own resume can become primary and be processed.
  perform 1 from public.resumes where id = p_resume_id and user_id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'resume_not_found');
  end if;

  -- Sign-up creates the row, so this is an update: never an insert.
  select * into v_profile from public.user_info where user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'profile_not_found');
  end if;
  v_was_filled := coalesce(v_profile.filled, false);

  -- An already-onboarded user resubmitting while a run is still going gets no
  -- second run now: the running one queues a follow-up when it finishes.
  v_running := v_was_filled
    and public.run_in_progress(v_profile.relevant_jobs_update_status, v_profile.relevance_started_at,
                               v_profile.updated_at, p_stale_seconds);

  -- These three aren't user_info columns.
  v_surface := v_input ->> '_surface';
  if v_surface is null or v_surface not in ('form', 'agent', 'mcp') then
    v_surface := null;
  end if;
  v_profile := jsonb_populate_record(v_profile, v_input - '_surface' - 'phone' - 'phone_country');

  update public.user_info u
     set full_name = v_profile.full_name,
         desired_roles = v_profile.desired_roles,
         job_type = v_profile.job_type,
         salary_currency = v_profile.salary_currency,
         min_salary = v_profile.min_salary,
         max_salary = v_profile.max_salary,
         preferred_locations = v_profile.preferred_locations,
         experience_years = v_profile.experience_years,
         top_skills = v_profile.top_skills,
         work_style_preferences = v_profile.work_style_preferences,
         company_size_preference = v_profile.company_size_preference,
         linkedin_url = v_profile.linkedin_url,
         github_url = v_profile.github_url,
         industry_preferences = v_profile.industry_preferences,
         career_goals_short_term = v_profile.career_goals_short_term,
         career_goals_long_term = v_profile.career_goals_long_term,
         visa_sponsorship_required = v_profile.visa_sponsorship_required,
         email = coalesce(nullif(p_email, ''), u.email),
         filled = true,
         -- Queued, not run yet: show matches as being generated (and stop the
         -- jobs page offering a second, parallel generation).
         relevant_jobs_update_status = 'progress',
         relevance_started_at = case when v_running then u.relevance_started_at else now() end,
         profile_refresh_requested_at = case
           when v_running then now() else u.profile_refresh_requested_at end,
         updated_at = now()
   where u.user_id = p_user_id;

  -- One statement, so the user never has two primaries or none.
  update public.resumes
     set is_primary = (id = p_resume_id)
   where user_id = p_user_id
     and (is_primary or id = p_resume_id);

  -- Someone onboarded with no row (filled outside this function) isn't owed a
  -- bonus either.
  -- Whether this is also the start: nothing saved yet. The row alone doesn't
  -- say, since a free parse and the reminder email create it first.
  v_created := not v_was_filled and not exists (
    select 1 from public.applicant_onboarding
     where user_id = p_user_id
       and (draft <> '{}'::jsonb or resume_id is not null or completed_at is not null)
  );

  insert into public.applicant_onboarding (user_id, bonus_eligible)
  values (p_user_id, not v_was_filled)
  on conflict (user_id) do nothing;

  -- The first completion only (OB-REQ-034). `filled` alone doesn't decide it:
  -- the user can reset that, but not completed_at. An onboarded user editing
  -- their profile leaves all of this alone.
  update public.applicant_onboarding
     set completed_at = now(),
         completed_surface = v_surface,
         draft = '{}'::jsonb,
         suggested = '{}',
         updated_at = now()
   where user_id = p_user_id
     and completed_at is null
     and not v_was_filled;
  get diagnostics v_rows = row_count;
  v_first := v_rows > 0;

  -- The phone (OB-REQ-016, OB-REQ-017): not sent keeps the saved number, sent
  -- empty removes it. The app validates it; the table's check backs that up.
  if v_input ? 'phone' then
    v_phone := nullif(btrim(v_input ->> 'phone'), '');
    v_country := nullif(btrim(v_input ->> 'phone_country'), '');
    if v_phone is null then
      delete from public.applicant_contacts where user_id = p_user_id;
    else
      insert into public.applicant_contacts as c (user_id, phone, phone_country)
      values (p_user_id, v_phone, v_country)
      on conflict (user_id) do update
        set phone = excluded.phone,
            phone_country = case
              when v_input ? 'phone_country' then excluded.phone_country
              when c.phone = excluded.phone then c.phone_country
            end,
            phone_verified_at = case when c.phone = excluded.phone then c.phone_verified_at end,
            updated_at = now();
    end if;
  end if;

  if v_running then
    return jsonb_build_object('ok', true, 'queued', false, 'deferred', true,
                              'first_completion', v_first, 'row_created', v_created);
  end if;

  -- pgmq is table-backed, so the message commits or rolls back with the rest.
  perform pgmq.send(
    'onboarding_pipeline',
    jsonb_build_object('userId', p_user_id, 'resumeId', p_resume_id, 'shouldParse', p_should_parse)
  );

  return jsonb_build_object('ok', true, 'queued', true, 'first_completion', v_first, 'row_created', v_created);
end $$;

revoke all on function public.complete_applicant_onboarding(uuid, uuid, jsonb, text, boolean, integer)
  from public, anon, authenticated;
grant execute on function public.complete_applicant_onboarding(uuid, uuid, jsonb, text, boolean, integer)
  to service_role;
