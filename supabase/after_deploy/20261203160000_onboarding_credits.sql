-- Onboarding credits (plan/onboarding/feature-onboarding-completion-spec.md,
-- OBT-050; migration B). Needs 20261203120000_applicant_onboarding.sql.
--
-- - complete_applicant_onboarding adds 5 credits on the first completion, once
--   per account, and returns them as `bonus`. Same signature, so deployed code
--   keeps working (OB-CON-003).
-- - claim_free_onboarding_parse / release_free_onboarding_parse give someone
--   who isn't onboarded 2 free resume parses. Service role only.
--
-- The recharge threshold and the referral reward don't change (OB-CON-001). The
-- lower ai_credits default is in supabase/after_deploy/, to be applied only
-- once the code using these is live.

-- ------------------------------------------------------------- free parses

-- Takes one free parse before the model call. False once both are used, or
-- when the user is onboarded: by `filled`, or by a completion or backfill the
-- user can't reset (OB-REQ-006).
create or replace function public.claim_free_onboarding_parse(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  perform 1 from public.user_info where user_id = p_user_id and not coalesce(filled, false);
  if not found then
    return false;
  end if;

  insert into public.applicant_onboarding (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  -- The update locks the row, so two uploads at once can't take one slot.
  -- 2 is ONBOARDING_FREE_PARSES in helpers/user/onboarding-config.ts.
  update public.applicant_onboarding
     set free_parses_used = free_parses_used + 1
   where user_id = p_user_id
     and free_parses_used < 2
     and bonus_eligible
     and completed_at is null;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

-- Gives a slot back after a parse or save that failed.
create or replace function public.release_free_onboarding_parse(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.applicant_onboarding
     set free_parses_used = free_parses_used - 1
   where user_id = p_user_id
     and free_parses_used > 0;
$$;

revoke all on function public.claim_free_onboarding_parse(uuid) from public, anon, authenticated;
grant execute on function public.claim_free_onboarding_parse(uuid) to service_role;
revoke all on function public.release_free_onboarding_parse(uuid) from public, anon, authenticated;
grant execute on function public.release_free_onboarding_parse(uuid) to service_role;

-- --------------------------------------------------------------- completion

-- As in 20261203120000_applicant_onboarding.sql, plus the bonus.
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
  v_bonus integer := 0;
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

  -- The bonus, once per account and only with the first completion
  -- (OB-REQ-002, OB-REQ-003). bonus_granted_at is claimed while the user_info
  -- row is locked, so two completions at once grant it once. This function is
  -- security definer, so the live prevent_ai_credits_update guard, which only
  -- reverts writes made as `authenticated`, lets it through (OB-SEC-001).
  if v_first then
    update public.applicant_onboarding
       set bonus_granted_at = now()
     where user_id = p_user_id
       and bonus_eligible
       and bonus_granted_at is null;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      -- ONBOARDING_BONUS_CREDITS in helpers/user/onboarding-config.ts.
      v_bonus := 5;
      update public.user_info
         set ai_credits = coalesce(ai_credits, 0) + v_bonus
       where user_id = p_user_id;
    end if;
  end if;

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
                              'first_completion', v_first, 'row_created', v_created, 'bonus', v_bonus);
  end if;

  -- pgmq is table-backed, so the message commits or rolls back with the rest.
  perform pgmq.send(
    'onboarding_pipeline',
    jsonb_build_object('userId', p_user_id, 'resumeId', p_resume_id, 'shouldParse', p_should_parse)
  );

  return jsonb_build_object('ok', true, 'queued', true, 'first_completion', v_first, 'row_created', v_created,
                            'bonus', v_bonus);
end $$;

revoke all on function public.complete_applicant_onboarding(uuid, uuid, jsonb, text, boolean, integer)
  from public, anon, authenticated;
grant execute on function public.complete_applicant_onboarding(uuid, uuid, jsonb, text, boolean, integer)
  to service_role;
