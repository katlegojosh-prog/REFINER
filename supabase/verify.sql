-- Checks for supabase/schema.sql. Run after it, in the SQL editor.
-- Every row of every result should read "ok".

-- 1. The table exists, with its columns and their types.
select
  case when count(*) = 11 then 'ok' else 'FAIL: expected 11 columns, found ' || count(*) end as waste_columns
from information_schema.columns
where table_schema = 'public' and table_name = 'waste_records';

select
  case when count(*) = 0 then 'ok' else 'FAIL: wrong types on ' || string_agg(column_name, ', ') end as waste_types
from information_schema.columns
where table_schema = 'public' and table_name = 'waste_records'
  and (
    (column_name = 'cost_value' and data_type <> 'numeric')
    or (column_name = 'quantity' and data_type <> 'integer')
    or (column_name = 'created_at' and data_type <> 'timestamp with time zone')
    or (column_name = 'created_by' and data_type <> 'uuid')
    or (column_name = 'store_id' and data_type <> 'uuid')
  );

-- 2. The reason list is closed.
select
  case when count(*) = 1 then 'ok' else 'FAIL: reason check is missing' end as waste_reason_check
from pg_constraint
where conrelid = 'public.waste_records'::regclass
  and contype = 'c'
  and pg_get_constraintdef(oid) like '%expired%damaged%stolen%scan%other%';

-- 3. "Other" needs a note.
select
  case when count(*) = 1 then 'ok' else 'FAIL: other needs a note is missing' end as waste_note_check
from pg_constraint
where conrelid = 'public.waste_records'::regclass
  and conname = 'waste_other_needs_note';

-- 4. Row level security is on, and the three policies are there.
select
  case when relrowsecurity then 'ok' else 'FAIL: row level security is off' end as waste_rls
from pg_class where oid = 'public.waste_records'::regclass;

select
  case when count(*) = 3 then 'ok' else 'FAIL: expected 3 policies, found ' || count(*) end as waste_policies
from pg_policies
where schemaname = 'public' and tablename = 'waste_records';

select policyname, cmd
from pg_policies
where schemaname = 'public' and tablename = 'waste_records'
order by policyname;

-- 5. The read policy names a manager, and the insert policy pins the author.
select
  case
    when bool_and(qual like '%manager%') then 'ok'
    else 'FAIL: a manager cannot read the shop''s records'
  end as waste_manager_reads
from pg_policies
where schemaname = 'public' and tablename = 'waste_records' and cmd = 'SELECT';

select
  case
    when bool_and(with_check like '%created_by = auth.uid()%') then 'ok'
    else 'FAIL: insert does not pin the author'
  end as waste_insert_own
from pg_policies
where schemaname = 'public' and tablename = 'waste_records' and cmd = 'INSERT';

-- 6. The index that the report reads through.
select
  case when count(*) = 1 then 'ok' else 'FAIL: missing store/date index' end as waste_index
from pg_indexes
where schemaname = 'public' and indexname = 'waste_records_store_created_idx';
