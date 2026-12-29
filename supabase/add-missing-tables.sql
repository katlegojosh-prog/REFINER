-- Add missing tables for Mission 1.1 (as they exist in the live database)
-- Supabase project: jtrazntehcwbwhlwanki
-- The app writes only to: products, product_events, profiles
-- Tables: store_members, waste_records, planogram
-- Helper: store_role(uuid) already exists

-- ============================================================================
-- 1. store_members table
-- Stores shop membership with roles (owner, manager, staff)
-- Already exists in the database with RLS policies
-- ============================================================================

-- Table already exists --
-- store_members: store_id, user_id, role, created_at
-- RLS policies use public.store_role() helper

-- ============================================================================
-- 2. waste_records table
-- Stores product write-off records
-- Already exists in the database with RLS policies
-- ============================================================================

-- Table already exists --
-- waste_records: id, store_id, product_id, name, quantity, reason, note, cost_value, basis, created_at, created_by
-- RLS policies use public.store_role() helper and created_by check

-- ============================================================================
-- 3. planogram table
-- Stores the planogram data (fridges, slots) per store
-- One row per store, contains the planogram JSON
-- ============================================================================

create table if not exists public.planogram (
  store_id uuid primary key,
  plan_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.planogram enable row level security;

-- Policy: owner/manager can read planogram
drop policy if exists planogram_read on public.planogram;
create policy planogram_read on public.planogram
  for select to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));

-- Policy: owner/manager can update planogram
drop policy if exists planogram_update on public.planogram;
create policy planogram_update on public.planogram
  for update to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));

-- Policy: owner/manager can insert planogram (for new stores)
drop policy if exists planogram_insert on public.planogram;
create policy planogram_insert on public.planogram
  for insert to authenticated
  with check (public.store_role(store_id) in ('owner', 'manager'));

-- Policy: owner/manager can delete planogram
drop policy if exists planogram_delete on public.planogram;
create policy planogram_delete on public.planogram
  for delete to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));

-- ============================================================================
-- Verification queries
-- ============================================================================

-- Check planogram exists
select 'planogram table exists' as status
from information_schema.tables
where table_schema = 'public' and table_name = 'planogram';

-- Check planogram columns
select 'planogram store_id' as column, column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'planogram';

-- Check store_role function
select 'store_role function exists' as status
from pg_proc
where proname = 'store_role';