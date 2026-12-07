-- One free AI Smart Search for finishing onboarding the first time ever.
-- bonus_eligible is false for everyone who had onboarded before.
alter table public.applicant_onboarding
  add column if not exists free_search_available boolean not null default false;

-- complete_applicant_onboarding sets completed_at once per account.
create or replace function public.grant_first_free_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.free_search_available := true;
  return new;
end $$;

drop trigger if exists applicant_onboarding_free_search on public.applicant_onboarding;
create trigger applicant_onboarding_free_search
  before update on public.applicant_onboarding
  for each row
  when (old.completed_at is null and new.completed_at is not null and new.bonus_eligible)
  execute function public.grant_first_free_search();

-- Users may call it for themselves: all they can do is use their own up.
create or replace function public.claim_free_search(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and p_user_id is distinct from auth.uid() then
    raise exception 'Not allowed to use another user''s free search';
  end if;
  update public.applicant_onboarding
     set free_search_available = false, updated_at = now()
   where user_id = p_user_id and free_search_available;
  return found;
end $$;

revoke all on function public.claim_free_search(uuid) from public, anon;
grant execute on function public.claim_free_search(uuid) to authenticated, service_role;
