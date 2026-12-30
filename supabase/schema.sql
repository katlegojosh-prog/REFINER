-- Waste records: one row for every write-off.
--
-- A row is a fact about the shop, not a note about a person: it keeps its own
-- copy of the line's name and the money it cost, so a deleted product does not
-- erase the loss. Reason and cost basis are checked here as well as in the app.
--
-- Run this file once against a fresh project, then run verify.sql.

-- ---------------------------------------------------------------
-- Support: the membership table the policies read.
-- ---------------------------------------------------------------
-- The app's live data sits in Firestore today; this table exists so the waste
-- policies have a single place to ask "what is this person's role in this
-- shop?". Create it only if it is not there, so a project that already has one
-- keeps its shape.

create table if not exists public.store_members (
  store_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'staff')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

alter table public.store_members enable row level security;

-- One owner per store: ownership is the single Owner profile (profiles.role
-- 'Owner'), and at most one store_members row may mirror it as 'owner'.
-- Triggers in supabase/migrations/20261230_owner_access_and_team_names.sql
-- stop the owner from being demoted or removed.
create unique index if not exists store_members_one_owner_per_store_idx
  on public.store_members (store_id)
  where lower(role) = 'owner';

-- ---------------------------------------------------------------
-- The table
-- ---------------------------------------------------------------

create table if not exists public.waste_records (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  product_id text not null,
  name text not null check (char_length(name) between 1 and 120),
  quantity integer not null check (quantity > 0 and quantity <= 100000),
  reason text not null check (reason in ('expired', 'damaged', 'stolen', 'scan', 'other')),
  note text not null default '' check (char_length(note) <= 200),
  -- Money is stored in the shop's own currency, as a number with two places.
  cost_value numeric(12, 2) not null check (cost_value >= 0),
  -- "cost" when the line had a cost price, "sell" when it did not.
  basis text not null check (basis in ('cost', 'sell')),
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users (id),
  -- "Other" is the only reason that must say something.
  constraint waste_other_needs_note check (reason <> 'other' or char_length(btrim(note)) > 0)
);

create index if not exists waste_records_store_created_idx
  on public.waste_records (store_id, created_at desc);

alter table public.waste_records enable row level security;

-- ---------------------------------------------------------------
-- Who may do what
-- ---------------------------------------------------------------
-- staff: insert their own record, and read their own back.
-- manager, owner: read the whole shop's records, and delete one (the app's
-- undo bar removes the record it just wrote).
-- Nobody edits a record: a write-off is history.

create or replace function public.store_role(target_store uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role from public.store_members m
  where m.store_id = target_store and m.user_id = auth.uid()
$$;

revoke all on function public.store_role(uuid) from public;
grant execute on function public.store_role(uuid) to authenticated;

drop policy if exists waste_read on public.waste_records;
create policy waste_read on public.waste_records
  for select to authenticated
  using (
    public.store_role(store_id) in ('owner', 'manager')
    or created_by = auth.uid()
  );

drop policy if exists waste_insert_own on public.waste_records;
create policy waste_insert_own on public.waste_records
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.store_role(store_id) in ('owner', 'manager', 'staff')
  );

drop policy if exists waste_delete on public.waste_records;
create policy waste_delete on public.waste_records
  for delete to authenticated
  using (
    public.store_role(store_id) in ('owner', 'manager')
    or created_by = auth.uid()
  );

-- Members read their own membership, so the app can show the right buttons.
drop policy if exists store_members_read_own on public.store_members;
create policy store_members_read_own on public.store_members
  for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------
-- Team invites table
-- ---------------------------------------------------------------

create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(store_id) on delete cascade,
  email text not null check (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  role text not null check (role in ('manager', 'staff')),
  invited_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id),
  unique (store_id, email)
);

alter table public.team_invites enable row level security;

-- Owner/manager can read invites for their store
drop policy if exists team_invites_read on public.team_invites;
create policy team_invites_read on public.team_invites
  for select to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));

-- Owner/manager can create invites (manager can only create staff)
drop policy if exists team_invites_create on public.team_invites;
create policy team_invites_create on public.team_invites
  for insert to authenticated
  with check (
    public.store_role(store_id) in ('owner', 'manager')
    and (
      public.store_role(store_id) = 'owner'
      or role = 'staff'
    )
  );

-- The invited person can read their own invite
drop policy if exists team_invites_read_own on public.team_invites;
create policy team_invites_read_own on public.team_invites
  for select to authenticated
  using (email = lower(request.auth.email));

-- The invited person can accept their own invite
drop policy if exists team_invites_accept on public.team_invites;
create policy team_invites_accept on public.team_invites
  for update to authenticated
  using (email = lower(request.auth.email))
  with check (
    accepted_at is null
    and (role = 'staff' or public.store_role(store_id) = 'owner')
  );
