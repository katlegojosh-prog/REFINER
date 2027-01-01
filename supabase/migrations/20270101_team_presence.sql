-- Team presence, last login, and login history.
-- Run once against Supabase project rmknyuckyvpmexrerdjf ("my-app").
-- Adds profiles.last_seen_at and profiles.last_login_at, touch_presence() and
-- record_login() RPCs, a login_history table, list_login_history(), and
-- recreates list_team_members() with the two new columns.

-- -------------------------------------------------------------- 1. Columns
alter table public.profiles
  add column if not exists last_seen_at timestamptz,
  add column if not exists last_login_at timestamptz;

-- Backfill last_login_at from auth.users.last_sign_in_at where missing.
update public.profiles p
   set last_login_at = u.last_sign_in_at
  from auth.users u
 where p.id = u.id
   and p.last_login_at is null;

-- ---------------------------------------------------------- 2. touch_presence
create or replace function public.touch_presence()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
     set last_seen_at = now()
   where id = auth.uid();
end $$;

revoke all on function public.touch_presence() from public;
revoke all on function public.touch_presence() from anon;
grant execute on function public.touch_presence() to authenticated;

-- --------------------------------------------------- 3. login_history table
create table if not exists public.login_history (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  user_id uuid not null,
  signed_in_at timestamptz not null default now(),
  device text not null default ''
);

create index if not exists login_history_store_signed_idx
  on public.login_history (store_id, signed_in_at desc);

alter table public.login_history enable row level security;

-- ----------------------------------------------------------- 4. record_login
create or replace function public.record_login(p_device text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store uuid;
  v_device text;
begin
  update public.profiles
     set last_login_at = now(),
         last_seen_at = now()
   where id = auth.uid();

  select store_id into v_store
    from public.profiles
   where id = auth.uid();

  if v_store is null then
    return;
  end if;

  v_device := left(coalesce(p_device, ''), 60);

  insert into public.login_history (store_id, user_id, signed_in_at, device)
  values (v_store, auth.uid(), now(), v_device);
end $$;

revoke all on function public.record_login(text) from public;
revoke all on function public.record_login(text) from anon;
grant execute on function public.record_login(text) to authenticated;

-- ----------------------------------------------------- 5. list_login_history
create or replace function public.list_login_history(p_store_id uuid, p_limit int default 20)
returns table (name text, role text, signed_in_at timestamptz, device text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if public.store_role(p_store_id) not in ('owner', 'manager') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;

  return query
  select coalesce(
           nullif(btrim(p.full_name), ''),
           nullif(btrim(p.name), ''),
           nullif(btrim(p.email), ''),
           left(lh.user_id::text, 8)
         ) as name,
         coalesce(lower(p.role), '') as role,
         lh.signed_in_at,
         lh.device
    from public.login_history lh
    left join public.profiles p on p.id = lh.user_id
   where lh.store_id = p_store_id
   order by lh.signed_in_at desc
   limit greatest(1, least(50, coalesce(p_limit, 20)));
end $$;

revoke all on function public.list_login_history(uuid, int) from public;
revoke all on function public.list_login_history(uuid, int) from anon;
grant execute on function public.list_login_history(uuid, int) to authenticated;

-- ------------------------------------------- 6. recreate list_team_members
-- pg_depend check was done before running this migration: no dependents.
drop function if exists public.list_team_members(uuid);

create function public.list_team_members(p_store_id uuid)
returns table (
  user_id uuid,
  role text,
  name text,
  email text,
  last_seen_at timestamptz,
  last_login_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if public.store_role(p_store_id) is null then
    raise exception 'Not a member of this store.' using errcode = '42501';
  end if;

  return query
  select t.user_id,
         t.role,
         coalesce(
           nullif(btrim(t.full_name), ''),
           nullif(btrim(t.name), ''),
           nullif(btrim(t.email), ''),
           left(t.user_id::text, 8)
         ) as resolved_name,
         coalesce(btrim(t.email), '') as resolved_email,
         t.last_seen_at,
         t.last_login_at
    from (
      select distinct on (x.user_id)
             x.user_id, x.role, x.full_name, x.name, x.email,
             x.last_seen_at, x.last_login_at
        from (
          select p.id as user_id,
                 'owner'::text as role,
                 p.full_name,
                 p.name,
                 p.email,
                 p.last_seen_at,
                 p.last_login_at,
                 0 as prio
            from public.profiles p
           where p.store_id = p_store_id
             and lower(coalesce(p.role, '')) = 'owner'
          union all
          select m.user_id,
                 lower(m.role) as role,
                 p.full_name,
                 p.name,
                 p.email,
                 p.last_seen_at,
                 p.last_login_at,
                 case when lower(m.role) = 'owner' then 0 else 1 end as prio
            from public.store_members m
            left join public.profiles p on p.id = m.user_id
           where m.store_id = p_store_id
        ) x
       order by x.user_id, x.prio
    ) t
   order by case t.role
              when 'owner' then 0
              when 'manager' then 1
              else 2
            end,
            resolved_name;
end $$;

revoke all on function public.list_team_members(uuid) from public;
revoke all on function public.list_team_members(uuid) from anon;
grant execute on function public.list_team_members(uuid) to authenticated;
