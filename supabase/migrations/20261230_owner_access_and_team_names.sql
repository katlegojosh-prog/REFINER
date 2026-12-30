-- One owner per store, owner access that cannot be lost, and team names.
-- Run once against Supabase project rmknyuckyvpmexrerdjf ("my-app").
--
-- Ownership rule (documented for this project):
--   A store has exactly ONE owner. The owner is the single public.profiles row
--   with store_id = the store id and lower(role) = 'owner'. Ownership never
--   depends on store_members: an owner profile is the source of truth and gets
--   full access on every sign-in, even when their store_members row is missing.
--   store_members may mirror the owner as role 'owner' for that profile only.
--
-- The database enforces the rule:
--   - one Owner profile per store (unique partial index);
--   - at most one owner row in store_members (unique partial index), only for
--     the store's Owner profile;
--   - the Owner profile cannot be demoted, moved to another store or deleted;
--   - the owner's store_members row cannot be demoted, moved or deleted, by a
--     manager or by the owner;
--   - no signed-in app user can create or promote another owner.
--
-- Live data repair included below:
--   Katlego (523bb838-d059-4e99-a084-31133eda2605, katlegojosh@gmail.com) stays
--   the owner of Sediba Express (5ed1ba00-0000-4000-8000-000000000001).
--   The demo account owner@sediba.example
--   (5ed1ba00-0000-4000-8000-000000000011) becomes a Manager, not an Owner.

-- ---------------------------------------------------------------- 1. Repair
do $$
declare
  v_store uuid := '5ed1ba00-0000-4000-8000-000000000001';
  v_owner uuid := '523bb838-d059-4e99-a084-31133eda2605';
  v_demo_owner uuid := '5ed1ba00-0000-4000-8000-000000000011';
  r record;
begin
  if exists (select 1 from public.stores where id = v_store) then
    if exists (select 1 from public.profiles where id = v_owner) then
      update public.profiles
         set store_id = v_store, role = 'Owner'
       where id = v_owner;
    end if;

    if exists (select 1 from public.profiles where id = v_demo_owner) then
      update public.profiles
         set role = 'Manager'
       where id = v_demo_owner
         and store_id = v_store
         and id <> v_owner
         and lower(coalesce(role, '')) = 'owner';
    end if;

    update public.store_members
       set role = 'manager'
     where store_id = v_store
       and lower(role) = 'owner'
       and user_id <> v_owner;

    if exists (select 1 from public.profiles where id = v_owner) then
      insert into public.store_members (store_id, user_id, role)
      values (v_store, v_owner, 'owner')
      on conflict (store_id, user_id) do update set role = 'owner';
    end if;
  end if;

  -- Any other store with more than one Owner profile keeps the earliest owner.
  for r in
    select id from (
      select id,
             row_number() over (
               partition by store_id order by created_at nulls last, id
             ) as rn
        from public.profiles
       where store_id is not null
         and lower(coalesce(role, '')) = 'owner'
         and store_id <> v_store
    ) ranked
    where rn > 1
  loop
    update public.profiles set role = 'Manager' where id = r.id;
  end loop;

  -- A store_members owner row must match the store's Owner profile.
  update public.store_members m
     set role = 'manager'
   where lower(m.role) = 'owner'
     and not exists (
       select 1 from public.profiles p
        where p.id = m.user_id
          and p.store_id = m.store_id
          and lower(coalesce(p.role, '')) = 'owner'
     );
end $$;

-- ------------------------------------------------------- 2. One owner rule
create unique index if not exists profiles_one_owner_per_store_idx
  on public.profiles (store_id)
  where store_id is not null and lower(coalesce(role, '')) = 'owner';

create unique index if not exists store_members_one_owner_per_store_idx
  on public.store_members (store_id)
  where lower(role) = 'owner';

create or replace function public.is_store_owner(
  target_store uuid,
  target_user uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = target_user
       and p.store_id = target_store
       and lower(coalesce(p.role, '')) = 'owner'
  )
$$;

revoke all on function public.is_store_owner(uuid, uuid) from public;
revoke all on function public.is_store_owner(uuid, uuid) from anon;
grant execute on function public.is_store_owner(uuid, uuid) to authenticated;

-- Owner first: the Owner profile always gets owner access, with or without a
-- store_members row.
create or replace function public.store_role(target_store uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1 from public.profiles p
       where p.id = auth.uid()
         and p.store_id = target_store
         and lower(coalesce(p.role, '')) = 'owner'
    ) then 'owner'
    else coalesce(
      (select lower(m.role) from public.store_members m
        where m.store_id = target_store and m.user_id = auth.uid()
        limit 1),
      (select lower(p.role) from public.profiles p
        where p.id = auth.uid() and p.store_id = target_store
        limit 1)
    )
  end
$$;

-- ---------------------------------------------------- 3. Protect the owner
create or replace function public.protect_owner_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if lower(coalesce(old.role, '')) = 'owner' and old.store_id is not null then
      raise exception 'The store owner account cannot be deleted.'
        using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if auth.uid() is not null and lower(coalesce(new.role, '')) = 'owner' then
      raise exception 'Ownership cannot be granted from the app.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if lower(coalesce(old.role, '')) = 'owner' and old.store_id is not null then
    if lower(coalesce(new.role, '')) <> 'owner'
       or new.store_id is distinct from old.store_id then
      raise exception 'The store owner cannot be demoted or moved.'
        using errcode = '42501';
    end if;
  end if;

  if auth.uid() is not null
     and lower(coalesce(new.role, '')) = 'owner'
     and lower(coalesce(old.role, '')) <> 'owner' then
    raise exception 'Ownership cannot be granted from the app.'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect_owner on public.profiles;
create trigger profiles_protect_owner
  before insert or update or delete on public.profiles
  for each row execute function public.protect_owner_profile();

create or replace function public.protect_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if tg_op = 'DELETE' then
    if lower(coalesce(old.role, '')) = 'owner'
       or public.is_store_owner(old.store_id, old.user_id) then
      raise exception 'The store owner cannot be removed from the team.'
        using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if lower(coalesce(old.role, '')) = 'owner'
       or public.is_store_owner(old.store_id, old.user_id) then
      if new.user_id is distinct from old.user_id
         or new.store_id is distinct from old.store_id
         or lower(coalesce(new.role, '')) <> 'owner' then
        raise exception 'The store owner cannot be demoted or moved.'
          using errcode = '42501';
      end if;
    end if;
  end if;

  if lower(coalesce(new.role, '')) = 'owner' then
    select p.id into v_owner
      from public.profiles p
     where p.store_id = new.store_id
       and lower(coalesce(p.role, '')) = 'owner'
     limit 1;
    if v_owner is null or v_owner is distinct from new.user_id then
      raise exception 'Only the store Owner profile can hold the owner role.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists store_members_protect_owner on public.store_members;
create trigger store_members_protect_owner
  before insert or update or delete on public.store_members
  for each row execute function public.protect_owner_membership();

-- Staff creation must never mint another Owner.
create or replace function public.manager_create_staff(
  p_email text,
  p_password text,
  p_full_name text,
  p_role text default 'Staff'::text
)
returns uuid
language plpgsql
security definer
set search_path to 'auth', 'public', 'extensions'
as $function$
declare
  uid uuid := gen_random_uuid();
  e text := lower(trim(p_email));
  r text;
  sid uuid;
begin
  if auth.uid() is null or not public.is_manager() then
    raise exception 'not_authorized' using errcode = 'insufficient_privilege';
  end if;
  sid := public.current_store_id();
  if sid is null then
    raise exception 'no_store' using errcode = 'check_violation';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'weak_password' using errcode = 'check_violation';
  end if;
  r := case
    when lower(coalesce(p_role, '')) = 'manager' then 'Manager'
    else 'Staff'
  end;
  if exists (select 1 from auth.users u where lower(u.email) = e) then
    raise exception 'email_taken' using errcode = 'unique_violation';
  end if;
  perform set_config('app.staff_invite', 'on', true);
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    email_change_token_current
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
    e, crypt(p_password, gen_salt('bf')), now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', p_full_name),
    '', '', '', '', ''
  );
  insert into auth.identities (
    id, provider_id, user_id, identity_data, provider, last_sign_in_at,
    created_at, updated_at
  ) values (
    gen_random_uuid(), uid::text, uid,
    jsonb_build_object('sub', uid::text, 'email', e), 'email',
    now(), now(), now()
  );
  insert into public.profiles (id, name, email, role, store_id, full_name)
  values (uid, p_full_name, e, r, sid, p_full_name)
  on conflict (id) do update
    set role = excluded.role,
        store_id = excluded.store_id,
        full_name = excluded.full_name,
        email = excluded.email;
  return uid;
end $function$;

-- ------------------------------------------------- 4. Names for the team UI
-- Rows go only to a signed-in caller who belongs to the store. The owner row
-- comes from the Owner profile even when there is no store_members row.
create or replace function public.list_team_members(p_store_id uuid)
returns table (user_id uuid, role text, name text, email text)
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
         coalesce(btrim(t.email), '') as resolved_email
    from (
      select distinct on (x.user_id)
             x.user_id, x.role, x.full_name, x.name, x.email
        from (
          select p.id as user_id,
                 'owner'::text as role,
                 p.full_name,
                 p.name,
                 p.email,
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
