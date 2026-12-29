-- Team invites by email. Run once in the SQL editor of project jtrazntehcwbwhlwanki.
-- Live reality (checked 2026-12-15): public.stores(id), public.store_members(store_id,user_id,role),
-- public.profiles(role,store_id), helpers store_role(uuid)/current_store_id()/is_manager().
-- store_role() reads store_members only, but live owner/manager roles also live in profiles.
-- So this migration makes store_role() fall back to profiles for the caller's own store.

create or replace function public.store_role(target_store uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select m.role from public.store_members m
      where m.store_id = target_store and m.user_id = auth.uid() limit 1),
    (select lower(p.role) from public.profiles p
      where p.id = auth.uid() and p.store_id = target_store limit 1)
  )
$$;

create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager', 'staff')),
  invited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id)
);
create unique index if not exists team_invites_store_email_uidx
  on public.team_invites (store_id, lower(email)) where accepted_at is null;
create index if not exists team_invites_email_idx
  on public.team_invites (lower(email)) where accepted_at is null;
create index if not exists team_invites_store_idx
  on public.team_invites (store_id, created_at desc);
alter table public.team_invites enable row level security;

drop policy if exists team_invites_read on public.team_invites;
create policy team_invites_read on public.team_invites
  for select to authenticated
  using (public.store_role(store_id) in ('owner','manager'));

drop policy if exists team_invites_create on public.team_invites;
create policy team_invites_create on public.team_invites
  for insert to authenticated
  with check (
    invited_by = auth.uid()
    and public.store_role(store_id) in ('owner','manager')
    and (public.store_role(store_id) = 'owner' or role = 'staff')
  );

drop policy if exists team_invites_read_own on public.team_invites;
create policy team_invites_read_own on public.team_invites
  for select to authenticated
  using (lower(email) = lower(coalesce((select email from auth.users where id = auth.uid()), '')));

drop policy if exists team_invites_delete on public.team_invites;
create policy team_invites_delete on public.team_invites
  for delete to authenticated
  using (
    public.store_role(store_id) in ('owner','manager')
    and (public.store_role(store_id) = 'owner' or role = 'staff')
  );

-- Accept atomically as the invitee: joins store_members + profiles (only if real
-- auth.users row exists check is implicit), marks accepted. Returns true if accepted.
create or replace function public.accept_team_invite()
returns boolean language plpgsql security definer set search_path = public, auth
as $$
declare inv public.team_invites%rowtype; my_email text;
begin
  select lower(u.email) into my_email from auth.users u where u.id = auth.uid();
  if my_email is null then return false; end if;
  select * into inv from public.team_invites
    where lower(email) = my_email and accepted_at is null
    order by created_at asc limit 1 for update;
  if not found then return false; end if;
  insert into public.store_members(store_id, user_id, role)
    values (inv.store_id, auth.uid(), inv.role)
    on conflict (store_id, user_id) do update set role = excluded.role;
  -- Link the profile to this store when it is free or already this store.
  update public.profiles set store_id = inv.store_id, role = inv.role
    where id = auth.uid() and (store_id is null or store_id = inv.store_id);
  update public.team_invites set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return true;
end $$;
revoke all on function public.accept_team_invite() from public;
grant execute on function public.accept_team_invite() to authenticated;
