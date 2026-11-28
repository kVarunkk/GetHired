-- Onboarding completion (plan/onboarding/feature-onboarding-completion-tasks.md,
-- OBT-020, OBT-050, OBT-054): block 1 access to the two new tables, block 2
-- the backfill, block 3 completion, block 4 the phone number, block 5 the
-- bonus, block 6 the free parses, block 8 the signup default (checked once
-- migration C is applied), block 9 the profile update offers. Runs in a transaction that
-- always rolls back, so it's safe against the linked project once the
-- migrations are applied:
--   npx supabase db query --linked -f supabase/tests/onboarding_completion.sql
-- Any failed check raises an exception; success prints 'onboarding_completion: ok'.

begin;

create function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    case when p_user is null then '' else json_build_object('sub', p_user, 'role', 'authenticated')::text end, true)
$$;

create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'failed: %', p_label; end if;
end $$;

-- Runs p_sql and requires it to be refused for lack of privilege.
create function pg_temp.refused(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when insufficient_privilege then
    return;
  end;
  raise exception 'failed: % was allowed', p_label;
end $$;

grant execute on function pg_temp.act(uuid), pg_temp.check(boolean, text), pg_temp.refused(text, text) to authenticated;

-- Seed: Ada (new), Grace (new, no onboarding row), a company owner Ada applied to.
insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) values
  ('0b000000-0000-4000-8000-000000000001', 'ada@onboarding.test', 'authenticated', 'authenticated', now(), '{}'),
  ('0b000000-0000-4000-8000-000000000002', 'grace@onboarding.test', 'authenticated', 'authenticated', now(), '{}'),
  ('0b000000-0000-4000-8000-000000000003', 'hr@onboarding.test', 'authenticated', 'authenticated', now(), '{}');

insert into public.user_info (user_id, email) values
  ('0b000000-0000-4000-8000-000000000001', 'ada@onboarding.test'),
  ('0b000000-0000-4000-8000-000000000002', 'grace@onboarding.test')
on conflict (user_id) do nothing;

insert into public.resumes (id, user_id, name, is_primary) values
  ('0b100000-0000-4000-8000-000000000001', '0b000000-0000-4000-8000-000000000001', 'Ada CV', true),
  ('0b100000-0000-4000-8000-000000000002', '0b000000-0000-4000-8000-000000000002', 'Grace CV', true);

insert into public.company_info (id, user_id, name, email) values
  ('0bc00000-0000-4000-8000-000000000001', '0b000000-0000-4000-8000-000000000003', 'Onboard Co', 'hr@onboarding.test');
insert into public.all_jobs (id, job_name, job_url, company_name, platform, status) values
  ('0bd00000-0000-4000-8000-000000000001', 'J1', 'https://onboard.test/jobs/1', 'Onboard Co', 'gethired', 'active');
insert into public.job_postings (id, company_id, title, job_id, status) values
  ('0be00000-0000-4000-8000-000000000001', '0bc00000-0000-4000-8000-000000000001', 'J1', '0bd00000-0000-4000-8000-000000000001', 'active');
insert into public.applications (applicant_user_id, job_post_id, all_jobs_id) values
  ('0b000000-0000-4000-8000-000000000001', '0be00000-0000-4000-8000-000000000001', '0bd00000-0000-4000-8000-000000000001');

insert into public.applicant_onboarding (user_id, draft, suggested) values
  ('0b000000-0000-4000-8000-000000000001', '{"full_name":"Ada"}', '{full_name}');
insert into public.applicant_contacts (user_id, phone, phone_country) values
  ('0b000000-0000-4000-8000-000000000001', '+919876543210', 'IN');

-- ===================================================== block 1: access
-- OB-SEC-003, OB-SEC-004.

set local role authenticated;
select pg_temp.act('0b000000-0000-4000-8000-000000000001');

select pg_temp.check(
  (select count(*) = 1 from public.applicant_onboarding), '1.1 own onboarding row only');
select pg_temp.check(
  (select count(*) = 1 from public.applicant_contacts), '1.2 own contact row only');

select pg_temp.refused(
  $q$insert into public.applicant_onboarding (user_id) values ('0b000000-0000-4000-8000-000000000001')$q$,
  '1.3 insert onboarding');
select pg_temp.refused(
  $q$update public.applicant_onboarding set bonus_granted_at = null, free_parses_used = 0$q$, '1.4 update onboarding');
select pg_temp.refused($q$delete from public.applicant_onboarding$q$, '1.5 delete onboarding');
select pg_temp.refused(
  $q$insert into public.applicant_contacts (user_id, phone) values ('0b000000-0000-4000-8000-000000000001', '+14155550100')$q$,
  '1.6 insert contact');
select pg_temp.refused(
  $q$update public.applicant_contacts set phone_verified_at = now()$q$, '1.7 update contact');
select pg_temp.refused($q$delete from public.applicant_contacts$q$, '1.8 delete contact');
select pg_temp.refused(
  $q$select public.complete_applicant_onboarding('0b000000-0000-4000-8000-000000000001', '0b100000-0000-4000-8000-000000000001', '{}', '', false)$q$,
  '1.9 the completion RPC');

-- The company Ada applied to reads neither.
select pg_temp.act('0b000000-0000-4000-8000-000000000003');
select pg_temp.check((select count(*) = 0 from public.applicant_onboarding), '1.10 company reads no onboarding');
select pg_temp.check((select count(*) = 0 from public.applicant_contacts), '1.11 company reads no phone');

reset role;
select pg_temp.act(null);

-- ===================================================== block 2: backfill
-- OB-REQ-004: every user onboarded when the migration ran has a row without
-- the bonus. Rows completed since carry completed_at.

select pg_temp.check(
  not exists (
    select 1 from public.user_info i
      join auth.users u on u.id = i.user_id
      left join public.applicant_onboarding o on o.user_id = i.user_id
     where i.filled and o.user_id is null),
  '2.1 every onboarded user has a row');

-- ===================================================== block 3: completion
-- OB-REQ-030, OB-REQ-034.

do $$
declare
  ada uuid := '0b000000-0000-4000-8000-000000000001';
  ada_cv uuid := '0b100000-0000-4000-8000-000000000001';
  grace uuid := '0b000000-0000-4000-8000-000000000002';
  grace_cv uuid := '0b100000-0000-4000-8000-000000000002';
  profile jsonb := '{"full_name":"Ada Lovelace","desired_roles":["Engineer"],"job_type":["Fulltime"],
    "salary_currency":"INR","min_salary":1500000,"preferred_locations":["Bengaluru"],
    "experience_years":0,"top_skills":["React"]}';
  r jsonb;
  o public.applicant_onboarding;
  first_at timestamptz;
begin
  r := public.complete_applicant_onboarding(ada, ada_cv, profile || '{"_surface":"agent"}', '', false);
  perform pg_temp.check((r ->> 'ok')::boolean and (r ->> 'first_completion')::boolean, '3.1 first completion');
  select * into o from public.applicant_onboarding where user_id = ada;
  perform pg_temp.check(o.completed_at is not null and o.completed_surface = 'agent', '3.2 completed_at and surface');
  perform pg_temp.check(o.draft = '{}'::jsonb and o.suggested = '{}', '3.3 draft cleared');
  perform pg_temp.check(
    (select filled and experience_years = 0 and full_name = 'Ada Lovelace' from public.user_info where user_id = ada),
    '3.4 profile saved without work style or company size');
  first_at := o.completed_at;

  update public.applicant_onboarding
     set completed_at = now() - interval '1 day', draft = '{"full_name":"x"}'
   where user_id = ada
   returning completed_at into first_at;
  r := public.complete_applicant_onboarding(ada, ada_cv, profile || '{"_surface":"form"}', '', false);
  perform pg_temp.check(not (r ->> 'first_completion')::boolean, '3.5 a resubmit is not a first completion');
  select * into o from public.applicant_onboarding where user_id = ada;
  perform pg_temp.check(
    o.completed_at = first_at and o.completed_surface = 'agent' and o.draft = '{"full_name":"x"}'::jsonb,
    '3.6 a resubmit leaves the onboarding row alone');

  -- Resetting `filled` through the API doesn't make another first completion.
  update public.user_info set filled = false where user_id = ada;
  r := public.complete_applicant_onboarding(ada, ada_cv, profile, '', false);
  perform pg_temp.check(not (r ->> 'first_completion')::boolean, '3.7 filled reset');

  r := public.complete_applicant_onboarding(grace, grace_cv, profile, '', false);
  perform pg_temp.check(
    (r ->> 'first_completion')::boolean and (r ->> 'row_created')::boolean, '3.8 no row yet');
  perform pg_temp.check(
    (select completed_at is not null and completed_surface is null and bonus_eligible
       from public.applicant_onboarding where user_id = grace),
    '3.9 the row is created, and a missing surface is null');
  perform pg_temp.check(
    not exists (select 1 from public.applicant_contacts where user_id = grace),
    '3.10 finishing without a phone works');
end $$;

-- ===================================================== block 4: phone
-- OB-REQ-016 to OB-REQ-018.

do $$
declare
  ada uuid := '0b000000-0000-4000-8000-000000000001';
  cv uuid := '0b100000-0000-4000-8000-000000000001';
  base jsonb := '{"full_name":"Ada Lovelace"}';
  c public.applicant_contacts;
begin
  update public.applicant_contacts set phone_verified_at = now() where user_id = ada;

  perform public.complete_applicant_onboarding(ada, cv, base, '', false);
  select * into c from public.applicant_contacts where user_id = ada;
  perform pg_temp.check(c.phone = '+919876543210' and c.phone_verified_at is not null, '4.1 omitted keeps it');

  perform public.complete_applicant_onboarding(ada, cv, base || '{"phone":"+919876543210"}', '', false);
  select * into c from public.applicant_contacts where user_id = ada;
  perform pg_temp.check(c.phone_country = 'IN' and c.phone_verified_at is not null, '4.2 same number keeps both');

  perform public.complete_applicant_onboarding(
    ada, cv, base || '{"phone":"+14155550100","phone_country":"US"}', '', false);
  select * into c from public.applicant_contacts where user_id = ada;
  perform pg_temp.check(
    c.phone = '+14155550100' and c.phone_country = 'US' and c.phone_verified_at is null, '4.3 a change');

  perform public.complete_applicant_onboarding(ada, cv, base || '{"phone":""}', '', false);
  perform pg_temp.check(
    not exists (select 1 from public.applicant_contacts where user_id = ada), '4.4 empty removes it');

  perform public.complete_applicant_onboarding(
    ada, cv, base || '{"phone":"+447911123456","phone_country":"GB"}', '', false);
  perform public.complete_applicant_onboarding(ada, cv, base || '{"phone":null}', '', false);
  perform pg_temp.check(
    not exists (select 1 from public.applicant_contacts where user_id = ada), '4.5 null removes it');
end $$;

-- ===================================================== block 5: bonus
-- OB-REQ-002 to OB-REQ-005, OB-SEC-001. Two completions at once are serialised
-- by the user_info row lock; here they run one after the other.

insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) values
  ('0b000000-0000-4000-8000-000000000004', 'linus@onboarding.test', 'authenticated', 'authenticated', now(), '{}'),
  ('0b000000-0000-4000-8000-000000000005', 'alan@onboarding.test', 'authenticated', 'authenticated', now(), '{}'),
  ('0b000000-0000-4000-8000-000000000006', 'barbara@onboarding.test', 'authenticated', 'authenticated', now(), '{}');
insert into public.user_info (user_id, email) values
  ('0b000000-0000-4000-8000-000000000004', 'linus@onboarding.test'),
  ('0b000000-0000-4000-8000-000000000005', 'alan@onboarding.test'),
  ('0b000000-0000-4000-8000-000000000006', 'barbara@onboarding.test')
on conflict (user_id) do nothing;
update public.user_info set ai_credits = 10 where user_id in
  ('0b000000-0000-4000-8000-000000000004', '0b000000-0000-4000-8000-000000000005',
   '0b000000-0000-4000-8000-000000000006');
insert into public.resumes (id, user_id, name, is_primary) values
  ('0b100000-0000-4000-8000-000000000004', '0b000000-0000-4000-8000-000000000004', 'Linus CV', true),
  ('0b100000-0000-4000-8000-000000000005', '0b000000-0000-4000-8000-000000000005', 'Alan CV', true),
  ('0b100000-0000-4000-8000-000000000006', '0b000000-0000-4000-8000-000000000006', 'Barbara CV', true);
-- Linus has a draft row; Alan has none; Barbara was onboarded before (backfill).
insert into public.applicant_onboarding (user_id) values ('0b000000-0000-4000-8000-000000000004');
insert into public.applicant_onboarding (user_id, bonus_eligible) values
  ('0b000000-0000-4000-8000-000000000006', false);

do $$
declare
  linus uuid := '0b000000-0000-4000-8000-000000000004';
  alan uuid := '0b000000-0000-4000-8000-000000000005';
  barbara uuid := '0b000000-0000-4000-8000-000000000006';
  profile jsonb := '{"full_name":"Test","desired_roles":["Engineer"],"job_type":["Fulltime"],
    "salary_currency":"INR","min_salary":1500000,"preferred_locations":["Bengaluru"],
    "experience_years":1,"top_skills":["React"]}';
  r jsonb;
  credits integer;
begin
  r := public.complete_applicant_onboarding(linus, '0b100000-0000-4000-8000-000000000004', profile, '', false);
  select ai_credits into credits from public.user_info where user_id = linus;
  perform pg_temp.check((r ->> 'bonus')::int = 5 and credits = 15, '5.1 granted, past the live credit guard');

  r := public.complete_applicant_onboarding(linus, '0b100000-0000-4000-8000-000000000004', profile, '', false);
  select ai_credits into credits from public.user_info where user_id = linus;
  perform pg_temp.check((r ->> 'bonus')::int = 0 and credits = 15, '5.2 granted once');

  update public.user_info set filled = false where user_id = linus;
  r := public.complete_applicant_onboarding(linus, '0b100000-0000-4000-8000-000000000004', profile, '', false);
  select ai_credits into credits from public.user_info where user_id = linus;
  perform pg_temp.check((r ->> 'bonus')::int = 0 and credits = 15, '5.3 not again after filled is reset');

  r := public.complete_applicant_onboarding(alan, '0b100000-0000-4000-8000-000000000005', profile, '', false);
  select ai_credits into credits from public.user_info where user_id = alan;
  perform pg_temp.check((r ->> 'bonus')::int = 5 and credits = 15, '5.4 granted with no row yet');

  r := public.complete_applicant_onboarding(barbara, '0b100000-0000-4000-8000-000000000006', profile, '', false);
  select ai_credits into credits from public.user_info where user_id = barbara;
  perform pg_temp.check((r ->> 'bonus')::int = 0 and credits = 10, '5.5 not for a backfilled user');
end $$;

-- ===================================================== block 6: free parses
-- OB-REQ-006.

insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) values
  ('0b000000-0000-4000-8000-000000000007', 'joan@onboarding.test', 'authenticated', 'authenticated', now(), '{}');
insert into public.user_info (user_id, email) values
  ('0b000000-0000-4000-8000-000000000007', 'joan@onboarding.test')
on conflict (user_id) do nothing;

do $$
declare
  joan uuid := '0b000000-0000-4000-8000-000000000007';
  linus uuid := '0b000000-0000-4000-8000-000000000004';
  barbara uuid := '0b000000-0000-4000-8000-000000000006';
begin
  perform pg_temp.check(public.claim_free_onboarding_parse(joan), '6.1 first, creating the row');
  perform pg_temp.check(public.claim_free_onboarding_parse(joan), '6.2 second');
  perform pg_temp.check(not public.claim_free_onboarding_parse(joan), '6.3 no third');

  perform public.release_free_onboarding_parse(joan);
  perform pg_temp.check(public.claim_free_onboarding_parse(joan), '6.4 a released slot is free again');

  perform public.release_free_onboarding_parse(joan);
  perform public.release_free_onboarding_parse(joan);
  perform public.release_free_onboarding_parse(joan);
  perform pg_temp.check(
    (select free_parses_used = 0 from public.applicant_onboarding where user_id = joan), '6.5 never below 0');

  perform pg_temp.check(not public.claim_free_onboarding_parse(linus), '6.6 not once onboarded');
  update public.user_info set filled = false where user_id in (linus, barbara);
  perform pg_temp.check(not public.claim_free_onboarding_parse(linus), '6.7 not after filled is reset');
  perform pg_temp.check(not public.claim_free_onboarding_parse(barbara), '6.8 nor for a backfilled user');
end $$;

set local role authenticated;
select pg_temp.act('0b000000-0000-4000-8000-000000000007');
select pg_temp.refused(
  $q$select public.claim_free_onboarding_parse('0b000000-0000-4000-8000-000000000007')$q$, '6.9 claim');
select pg_temp.refused(
  $q$select public.release_free_onboarding_parse('0b000000-0000-4000-8000-000000000007')$q$, '6.10 release');
reset role;
select pg_temp.act(null);

-- ===================================================== block 8: the default
-- OB-REQ-001. Checked once migration C (supabase/after_deploy/) is applied;
-- until then the result line says so.

create temporary table signup_default on commit drop as
  select column_default like '%15%' as applied
    from information_schema.columns
   where table_schema = 'public' and table_name = 'user_info' and column_name = 'ai_credits';

insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) values
  ('0b000000-0000-4000-8000-000000000008', 'edsger@onboarding.test', 'authenticated', 'authenticated', now(), '{}');
insert into public.user_info (user_id, email) values
  ('0b000000-0000-4000-8000-000000000008', 'edsger@onboarding.test')
on conflict (user_id) do nothing;

select pg_temp.check(
  not (select applied from signup_default)
    or (select ai_credits = 15 from public.user_info where user_id = '0b000000-0000-4000-8000-000000000008'),
  '8.1 a new account starts with 15');

-- ===================================================== block 9: update offers
-- OB-REQ-105 (migration D).

insert into public.profile_update_offers (user_id, resume_id, resume_revision, extracted) values
  ('0b000000-0000-4000-8000-000000000001', '0b100000-0000-4000-8000-000000000001', 1, '{"top_skills":["Go"]}'),
  ('0b000000-0000-4000-8000-000000000002', '0b100000-0000-4000-8000-000000000002', 1, '{}');

do $$
begin
  begin
    insert into public.profile_update_offers (user_id, resume_id, resume_revision, extracted) values
      ('0b000000-0000-4000-8000-000000000001', '0b100000-0000-4000-8000-000000000001', 1, '{}');
    raise exception 'failed: 9.1 a second offer for one revision was allowed';
  exception when unique_violation then null;
  end;
end $$;

set local role authenticated;
select pg_temp.act('0b000000-0000-4000-8000-000000000001');
select pg_temp.check((select count(*) = 1 from public.profile_update_offers), '9.2 own offers only');
select pg_temp.refused(
  $q$insert into public.profile_update_offers (user_id, resume_id, resume_revision, extracted)
     values ('0b000000-0000-4000-8000-000000000001', '0b100000-0000-4000-8000-000000000001', 2, '{}')$q$,
  '9.3 insert offer');
select pg_temp.refused($q$update public.profile_update_offers set status = 'pending'$q$, '9.4 update offer');
select pg_temp.refused($q$delete from public.profile_update_offers$q$, '9.5 delete offer');

select pg_temp.act('0b000000-0000-4000-8000-000000000003');
select pg_temp.check((select count(*) = 0 from public.profile_update_offers), '9.6 company reads no offers');
reset role;
select pg_temp.act(null);

delete from public.resumes where id = '0b100000-0000-4000-8000-000000000002';
select pg_temp.check(
  not exists (select 1 from public.profile_update_offers where resume_id = '0b100000-0000-4000-8000-000000000002'),
  '9.7 deleted with its resume');

select 'onboarding_completion: ok'
  || case when (select applied from signup_default) then ''
          else ' (block 8 not checked: migration C is still held)' end as result;

rollback;
