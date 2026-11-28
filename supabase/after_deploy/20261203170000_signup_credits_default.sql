-- New accounts start with 15 AI credits (OB-REQ-001; migration C, OBT-054).
-- Existing balances don't change.
--
-- Held in supabase/after_deploy/ so `supabase db push` can't apply it early:
-- move it to supabase/migrations/ and push only once the free onboarding parse
-- and the bonus are live (OB-CON-003). Before that, a new user who finishes
-- would be left with 10 credits.

alter table public.user_info alter column ai_credits set default 15;
