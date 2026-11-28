-- Asking an onboarded applicant to update their profile from a new main resume
-- (plan/onboarding/feature-onboarding-completion-spec.md §3A, OBT-070;
-- migration D). A row caches what one resume revision says, so switching
-- between resumes never reads the same one twice, and remembers the answer.
--
-- Same access as applicant_onboarding (OB-SEC-003): a user reads their own
-- rows, every write is the service role's, and no company can read them.
-- Additive, so the deployed applicant code keeps working.

create table if not exists public.profile_update_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid not null references public.resumes (id) on delete cascade,
  resume_revision integer not null,
  -- The suggested values read from the resume, in user_info column names, plus phone.
  extracted jsonb not null check (jsonb_typeof(extracted) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'applied', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resume_id, resume_revision)
);

comment on table public.profile_update_offers is
  'Profile updates suggested from a resume revision. Own rows readable; written only with the service role.';

create index if not exists profile_update_offers_user_id_idx on public.profile_update_offers (user_id);

alter table public.profile_update_offers enable row level security;

revoke all on table public.profile_update_offers from anon, authenticated;
grant select on table public.profile_update_offers to authenticated;
grant all on table public.profile_update_offers to service_role;

drop policy if exists "Users can read their own profile update offers" on public.profile_update_offers;
create policy "Users can read their own profile update offers"
  on public.profile_update_offers for select to authenticated
  using ((select auth.uid()) = user_id);
