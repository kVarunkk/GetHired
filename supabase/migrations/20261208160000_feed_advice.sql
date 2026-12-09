-- What a user with a thin job feed could change (helpers/jobs/feed-advice.ts),
-- and the free rebuild they get for accepting a suggestion, at most once a day.
create table if not exists public.feed_advice (
  user_id uuid primary key references auth.users (id) on delete cascade,
  match_count integer not null default 0,
  suggestions jsonb not null default '[]'::jsonb,
  free_rebuild_available boolean not null default false,
  free_rebuild_granted_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.feed_advice enable row level security;

-- Users read their own row. Only the server writes: the row decides what is free.
revoke all on table public.feed_advice from anon, authenticated;
grant select on table public.feed_advice to authenticated;
grant select, insert, update, delete on table public.feed_advice to service_role;

drop policy if exists "Users read their own feed advice" on public.feed_advice;
create policy "Users read their own feed advice"
  on public.feed_advice for select to authenticated
  using ((select auth.uid()) = user_id);

-- True when this call granted a free rebuild: none in the last 24 hours.
create or replace function public.grant_free_rebuild(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.feed_advice
     set free_rebuild_available = true, free_rebuild_granted_at = now()
   where user_id = p_user_id
     and (free_rebuild_granted_at is null or free_rebuild_granted_at < now() - interval '24 hours');
  return found;
end $$;

revoke all on function public.grant_free_rebuild(uuid) from public, anon, authenticated;
grant execute on function public.grant_free_rebuild(uuid) to service_role;

-- A free search is now either the first one after onboarding or a granted rebuild.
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
  if found then
    return true;
  end if;
  update public.feed_advice
     set free_rebuild_available = false
   where user_id = p_user_id and free_rebuild_available;
  return found;
end $$;
