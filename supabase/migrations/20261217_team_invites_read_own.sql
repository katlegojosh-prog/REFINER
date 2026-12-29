-- Fix the team_invites read refusal (HTTP 403, code 42501).
--
-- team_invites_read_own looked up the caller's email in auth.users. Row level
-- security policies run as the signed-in role (authenticated), which cannot
-- select auth.users, so every authenticated SELECT on team_invites failed with
-- "permission denied for table users", for owner, manager and staff alike.
--
-- Read the email claim from the caller's own JWT instead. Owner and manager
-- access stays in team_invites_read; the invited person still sees only their
-- own invite. No blanket read policy is added.

drop policy if exists team_invites_read_own on public.team_invites;

create policy team_invites_read_own on public.team_invites
  for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
