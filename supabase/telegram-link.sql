-- Link a staff account to @MERCHANT26BOT with a one-time code.
-- Run once against Supabase project jtrazntehcwbwhlwanki.
-- No service-role key is used: the bot calls redeem_telegram_code with the
-- publishable key (anon). create_telegram_link_code is for signed-in staff.

-- ------------------------------------------------------------------ tables

create table if not exists public.telegram_link_codes (
  code text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.telegram_link_codes enable row level security;

create table if not exists public.telegram_chats (
  chat_id bigint primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  linked_at timestamptz not null default now()
);

alter table public.telegram_chats enable row level security;

create table if not exists public.telegram_redeem_attempts (
  id bigserial primary key,
  chat_id bigint not null,
  at timestamptz not null default now()
);

create index if not exists telegram_redeem_attempts_chat_at_idx
  on public.telegram_redeem_attempts (chat_id, at desc);

alter table public.telegram_redeem_attempts enable row level security;

-- ------------------------------------------------------------ create code

create or replace function public.create_telegram_link_code(p_store_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789';
  v_uid uuid := auth.uid();
  v_role text;
  v_code text;
  v_tries int := 0;
  v_bytes bytea;
  v_i int;
  v_b int;
  v_index int;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  v_role := lower(coalesce(public.store_role(p_store_id), ''));
  if v_role not in ('owner', 'manager', 'staff') then
    raise exception 'not allowed for this store' using errcode = '42501';
  end if;

  -- Only this person's old unused codes for this store are cleared.
  delete from public.telegram_link_codes
   where user_id = v_uid
     and store_id = p_store_id
     and used_at is null;

  loop
    v_tries := v_tries + 1;
    v_code := '';
    -- gen_random_uuid() is crypto-random; uuid_send gives its 16 raw bytes.
    while length(v_code) < 8 loop
      v_bytes := uuid_send(gen_random_uuid());
      for v_i in 0..15 loop
        exit when length(v_code) >= 8;
        v_b := get_byte(v_bytes, v_i);
        -- 238 = 7 * 34, so the modulo has no bias.
        if v_b < 238 then
          v_index := v_b % 34;
          v_code := v_code || substr(alphabet, v_index + 1, 1);
        end if;
      end loop;
    end loop;

    begin
      insert into public.telegram_link_codes (code, user_id, store_id, expires_at)
      values (v_code, v_uid, p_store_id, now() + interval '10 minutes');
      return v_code;
    exception when unique_violation then
      if v_tries >= 5 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.create_telegram_link_code(uuid) from public;
revoke all on function public.create_telegram_link_code(uuid) from anon;
grant execute on function public.create_telegram_link_code(uuid) to authenticated;

-- ------------------------------------------------------------ redeem code

create or replace function public.redeem_telegram_code(p_code text, p_chat_id bigint)
returns table (user_id uuid, store_id uuid, full_name text, store_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_store uuid;
  v_attempts int;
  v_name text;
  v_store_name text;
begin
  if p_chat_id is null or p_code is null or btrim(p_code) = '' then
    return;
  end if;

  -- Clear old attempt rows, then throttle: 5 tries per chat per 10 minutes.
  delete from public.telegram_redeem_attempts
   where at < now() - interval '10 minutes';

  select count(*) into v_attempts
    from public.telegram_redeem_attempts a
   where a.chat_id = p_chat_id
     and a.at > now() - interval '10 minutes';
  if v_attempts >= 5 then
    return;
  end if;
  insert into public.telegram_redeem_attempts (chat_id) values (p_chat_id);

  -- One atomic update: a code can be used exactly once.
  update public.telegram_link_codes c
     set used_at = now()
   where c.code = upper(btrim(p_code))
     and c.used_at is null
     and c.expires_at > now()
  returning c.user_id, c.store_id into v_user, v_store;

  if v_user is null then
    return;
  end if;

  insert into public.telegram_chats (chat_id, user_id, store_id)
  values (p_chat_id, v_user, v_store)
  on conflict (chat_id) do update
    set user_id = excluded.user_id,
        store_id = excluded.store_id,
        linked_at = now();

  select coalesce(
           nullif(btrim(p.full_name), ''),
           nullif(btrim(p.name), ''),
           p.email,
           'Staff'
         )
    into v_name
    from public.profiles p
   where p.id = v_user;

  select s.name into v_store_name
    from public.stores s
   where s.id = v_store;

  return query
    select v_user,
           v_store,
           coalesce(v_name, 'Staff'),
           coalesce(v_store_name, 'your shop');
end;
$$;

revoke all on function public.redeem_telegram_code(text, bigint) from public;
grant execute on function public.redeem_telegram_code(text, bigint) to anon, authenticated;
