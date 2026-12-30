-- Canonical fixture for a fresh database (project rmknyuckyvpmexrerdjf, "my-app").
--
-- Rule: one owner per store. The owner is the single public.profiles row with
-- store_id set and lower(role) = 'owner'. Ownership never comes from
-- store_members. Migration 20261230_owner_access_and_team_names.sql enforces
-- this in the database, so a fresh database or an old seed cannot make two
-- owners even if it is run again.
--
-- Seeded demo ownership:
--   - Sediba Express (5ed1ba00-0000-4000-8000-000000000001) is owned by
--     Katlego Mothiba (katlegojosh@gmail.com). Create that sign-in account
--     first; this seed links it, then re-run the seed.
--   - owner@sediba.example is NOT the owner. That demo account is a Manager.
--   - manager@sediba.example is a Manager and staff@sediba.example is Staff.
--   - No demo account gets a store_members row with role 'owner'.

insert into public.stores (id, name)
values ('5ed1ba00-0000-4000-8000-000000000001', 'Sediba Express')
on conflict (id) do nothing;

do $$
declare
  v_store uuid := '5ed1ba00-0000-4000-8000-000000000001';
  v_owner uuid;
begin
  select p.id into v_owner
    from public.profiles p
   where lower(p.email) = 'katlegojosh@gmail.com'
   limit 1;

  if v_owner is null then
    raise notice 'Create the sign-in account katlegojosh@gmail.com, then re-run supabase/seed.sql.';
  else
    update public.profiles
       set store_id = v_store, role = 'Owner'
     where id = v_owner;
    insert into public.store_members (store_id, user_id, role)
    values (v_store, v_owner, 'owner')
    on conflict (store_id, user_id) do update set role = 'owner';
  end if;

  -- Demo accounts keep their names and roles, but never ownership.
  update public.profiles p
     set store_id = v_store,
         role = case
           when lower(p.email) = 'owner@sediba.example' then 'Manager'
           when lower(p.email) = 'manager@sediba.example' then 'Manager'
           when lower(p.email) = 'staff@sediba.example' then 'Staff'
           else p.role
         end
   where lower(p.email) in (
     'owner@sediba.example',
     'manager@sediba.example',
     'staff@sediba.example'
   )
     and (v_owner is null or p.id <> v_owner);

  update public.store_members m
     set role = 'manager'
   where m.store_id = v_store
     and lower(m.role) = 'owner'
     and (v_owner is null or m.user_id <> v_owner);

  insert into public.store_members (store_id, user_id, role)
  select v_store, p.id, case when lower(p.role) = 'manager' then 'manager' else 'staff' end
    from public.profiles p
   where p.store_id = v_store
     and lower(p.email) in ('owner@sediba.example', 'manager@sediba.example', 'staff@sediba.example')
     and (v_owner is null or p.id <> v_owner)
  on conflict (store_id, user_id) do update set role = excluded.role;
end $$;
