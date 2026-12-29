-- Accept the oldest open team invite for the signed-in user's email.
--
-- apps/web/src/lib/auth.ts calls rpc("accept_team_invite") on sign-in. The
-- function existed only in supabase/team-invites.sql, never in migrations, so
-- live project jtrazntehcwbwhlwanki returned 404 and invited people never joined.
--
-- Live facts checked 2026-12-18:
--   - public.store_members has PK (store_id, user_id), columns store_id,
--     user_id, role, created_at; role check allows owner, manager, staff.
--   - public.profiles has store_id, role, full_name; role text, default 'Staff'.
--   - public.team_invites has email, store_id, role (manager|staff),
--     accepted_at, accepted_by, invited_by.
--   - store_members and profiles are updated without assuming any extra unique
--     key. Oldest open invite for the caller email is locked with FOR UPDATE.
--
-- A member is never downgraded (owner > manager > staff). A profile or member
-- row that belongs to another store is left alone.
--
-- Live also has public.guard_profile_identity() on profiles (BEFORE UPDATE),
-- which refuses role/store_id changes by anyone who is not a manager. It runs
-- for invitees too, so it gets one narrow bypass: the transaction-local flag
-- set only inside accept_team_invite() for its own profile link. Direct client
-- updates still hit the guard.

create or replace function public.guard_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.accept_team_invite', true) = 'on' then
    return new;
  end if;
  if auth.uid() is null or public.is_manager() then
    return new;
  end if;
  if new.role is distinct from old.role or new.store_id is distinct from old.store_id then
    raise exception 'Only a manager can change a role or a shop.' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.accept_team_invite()
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  inv public.team_invites%rowtype;
  caller uuid := auth.uid();
  my_email text;
  wanted_role text;
  wanted_rank int;
  member_role text;
  profile_store uuid;
  profile_role text;
begin
  if caller is null then
    return false;
  end if;

  select lower(u.email) into my_email
    from auth.users u
   where u.id = caller;
  if coalesce(my_email, '') = '' then
    return false;
  end if;

  select * into inv
    from public.team_invites ti
   where lower(ti.email) = my_email
     and ti.accepted_at is null
   order by ti.created_at asc
   limit 1
   for update;
  if not found then
    return false;
  end if;

  wanted_role := lower(inv.role);
  wanted_rank := case wanted_role
    when 'owner' then 3
    when 'manager' then 2
    when 'staff' then 1
    else 0
  end;

  -- Join store_members: update the existing row for this store, else insert.
  -- No ON CONFLICT: the unique key may not exist. A row in another store is
  -- never changed or moved.
  select lower(m.role) into member_role
    from public.store_members m
   where m.store_id = inv.store_id
     and m.user_id = caller
   limit 1
   for update;

  if found then
    if (case member_role
          when 'owner' then 3
          when 'manager' then 2
          when 'staff' then 1
          else 0
        end) < wanted_rank then
      update public.store_members
         set role = wanted_role
       where store_id = inv.store_id
         and user_id = caller;
    end if;
  else
    insert into public.store_members (store_id, user_id, role)
    values (inv.store_id, caller, wanted_role);
  end if;

  -- Link the profile only when it is free or already this store. Never
  -- downgrade its role, and never take over a profile owned by another store.
  select p.store_id, lower(p.role) into profile_store, profile_role
    from public.profiles p
   where p.id = caller
   for update;

  if found and (profile_store is null or profile_store = inv.store_id) then
    perform set_config('app.accept_team_invite', 'on', true);
    update public.profiles
       set store_id = coalesce(profile_store, inv.store_id),
           role = case
             when (case profile_role
                     when 'owner' then 3
                     when 'manager' then 2
                     when 'staff' then 1
                     else 0
                   end) < wanted_rank
               then initcap(wanted_role)
             else role
           end
     where id = caller;
    perform set_config('app.accept_team_invite', 'off', true);
  end if;

  update public.team_invites
     set accepted_at = now(),
         accepted_by = caller
   where id = inv.id;

  return true;
end $$;

revoke all on function public.accept_team_invite() from public;
revoke all on function public.accept_team_invite() from anon;
grant execute on function public.accept_team_invite() to authenticated;
