-- QueueUp initial schema, security model, RPCs, and Realtime broadcast triggers.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.lists (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  slug text not null unique,
  title text not null check (pg_catalog.char_length(title) between 1 and 80),
  description text not null default '' check (pg_catalog.char_length(description) <= 300),
  capacity integer null check (capacity > 0),
  owner_id uuid not null,
  request_id uuid not null,
  created_at timestamptz not null default pg_catalog.now(),
  constraint lists_owner_request_unique unique (owner_id, request_id)
);

create table public.entries (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null,
  name text not null check (pg_catalog.char_length(name) between 1 and 40),
  name_key text not null,
  status text not null check (status in ('confirmed', 'waitlisted')),
  seq bigint generated always as identity not null,
  created_at timestamptz not null default pg_catalog.now(),
  constraint entries_list_user_unique unique (list_id, user_id),
  constraint entries_list_name_key_unique unique (list_id, name_key)
);

create index entries_list_status_seq_idx
  on public.entries (list_id, status, seq);

-- Invariant 1: RLS enabled, zero permissive policies, zero table privileges.
alter table public.lists enable row level security;
alter table public.entries enable row level security;

revoke all on table public.lists from public, anon, authenticated;
revoke all on table public.entries from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by anon/authenticated)
-- ---------------------------------------------------------------------------

create or replace function public.clean_display_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
$$;

create or replace function public.normalize_name_key(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.lower(public.clean_display_text(p_name));
$$;

create or replace function public.entries_compute_name_key()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := public.clean_display_text(new.name);
  new.name_key := public.normalize_name_key(new.name);
  return new;
end;
$$;

create trigger entries_set_name_key
  before insert or update of name on public.entries
  for each row
  execute function public.entries_compute_name_key();

-- Caller MUST hold FOR UPDATE lock on the parent public.lists row.
create or replace function public.promote_waitlist(p_list_id uuid, p_capacity integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_confirmed integer;
  v_open_slots integer;
begin
  if p_capacity is null then
    update public.entries
       set status = 'confirmed'
     where list_id = p_list_id
       and status = 'waitlisted';
    return;
  end if;

  select count(*)::integer
    into v_confirmed
    from public.entries
   where list_id = p_list_id
     and status = 'confirmed';

  v_open_slots := p_capacity - v_confirmed;

  if v_open_slots > 0 then
    update public.entries e
       set status = 'confirmed'
     where e.id in (
       select w.id
         from public.entries w
        where w.list_id = p_list_id
          and w.status = 'waitlisted'
        order by w.seq asc
        limit v_open_slots
     );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Realtime broadcast triggers (Invariant 7)
-- ---------------------------------------------------------------------------

create or replace function public.broadcast_list_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
begin
  if tg_op = 'DELETE' then
    v_slug := old.slug;
  else
    v_slug := new.slug;
  end if;

  if v_slug is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'list:' || v_slug, false);
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.broadcast_entry_list_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list_id uuid;
  v_slug text;
begin
  if tg_op = 'DELETE' then
    v_list_id := old.list_id;
  else
    v_list_id := new.list_id;
  end if;

  select l.slug
    into v_slug
    from public.lists l
   where l.id = v_list_id;

  -- NULL happens when entries are cascade-deleted alongside their parent list.
  if v_slug is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'list:' || v_slug, false);
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger lists_broadcast_changed
  after insert or update or delete on public.lists
  for each row
  execute function public.broadcast_list_changed();

create trigger entries_broadcast_changed
  after insert or update or delete on public.entries
  for each row
  execute function public.broadcast_entry_list_changed();

-- ---------------------------------------------------------------------------
-- Public RPC functions (the ONLY way to read or write)
-- ---------------------------------------------------------------------------

create or replace function public.create_list(
  p_title text,
  p_description text,
  p_capacity integer,
  p_request_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_title text;
  v_description text;
  v_slug text;
  v_attempt integer := 0;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'NOT_ALLOWED' using errcode = 'P0001';
  end if;

  if p_request_id is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  v_title := public.clean_display_text(p_title);
  v_description := pg_catalog.btrim(coalesce(p_description, ''));

  if pg_catalog.char_length(v_title) < 1 or pg_catalog.char_length(v_title) > 80 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  if pg_catalog.char_length(v_description) > 300 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  if p_capacity is not null and p_capacity <= 0 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  -- Idempotency check (Invariant 8).
  select l.slug
    into v_slug
    from public.lists l
   where l.owner_id = v_uid
     and l.request_id = p_request_id;

  if v_slug is not null then
    return v_slug;
  end if;

  loop
    v_attempt := v_attempt + 1;
    if v_attempt > 10 then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;

    v_slug := pg_catalog.substr(
      pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
      1,
      12
    );

    begin
      insert into public.lists (slug, title, description, capacity, owner_id, request_id)
      values (v_slug, v_title, v_description, p_capacity, v_uid, p_request_id)
      on conflict (owner_id, request_id) do nothing
      returning slug into v_slug;

      if v_slug is not null then
        return v_slug;
      end if;

      -- Concurrent request with the same (owner_id, request_id) won the insert.
      select l.slug
        into v_slug
        from public.lists l
       where l.owner_id = v_uid
         and l.request_id = p_request_id;

      return v_slug;
    exception
      when unique_violation then
        -- Only slug collision should reach here; retry with a new slug.
        continue;
    end;
  end loop;
end;
$$;

create or replace function public.get_list(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_slug text;
  v_list public.lists%rowtype;
  v_entries jsonb;
begin
  v_slug := pg_catalog.btrim(coalesce(p_slug, ''));
  if v_slug = '' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select *
    into v_list
    from public.lists l
   where l.slug = v_slug;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  v_uid := auth.uid();

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', e.id,
        'name', e.name,
        'status', e.status,
        'is_mine', (v_uid is not null and e.user_id = v_uid)
      )
      order by e.seq asc
    ),
    '[]'::jsonb
  )
    into v_entries
    from public.entries e
   where e.list_id = v_list.id;

  return pg_catalog.jsonb_build_object(
    'title', v_list.title,
    'description', v_list.description,
    'capacity', v_list.capacity,
    'is_owner', (v_uid is not null and v_list.owner_id = v_uid),
    'entries', v_entries
  );
end;
$$;

create or replace function public.join_list(p_slug text, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_slug text;
  v_name text;
  v_name_key text;
  v_list public.lists%rowtype;
  v_existing public.entries%rowtype;
  v_confirmed integer;
  v_status text;
  v_inserted public.entries%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'NOT_ALLOWED' using errcode = 'P0001';
  end if;

  v_slug := pg_catalog.btrim(coalesce(p_slug, ''));
  if v_slug = '' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Invariant 3: lock list row first.
  select *
    into v_list
    from public.lists l
   where l.slug = v_slug
   for update;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Invariant 4: idempotent check BEFORE validating name uniqueness.
  select *
    into v_existing
    from public.entries e
   where e.list_id = v_list.id
     and e.user_id = v_uid;

  if found then
    return pg_catalog.jsonb_build_object(
      'id', v_existing.id,
      'name', v_existing.name,
      'status', v_existing.status,
      'is_mine', true
    );
  end if;

  v_name := public.clean_display_text(p_name);
  if pg_catalog.char_length(v_name) < 1 or pg_catalog.char_length(v_name) > 40 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  v_name_key := public.normalize_name_key(v_name);

  if exists (
    select 1
      from public.entries e
     where e.list_id = v_list.id
       and e.name_key = v_name_key
  ) then
    raise exception 'NAME_TAKEN' using errcode = 'P0001';
  end if;

  if v_list.capacity is null then
    v_status := 'confirmed';
  else
    select count(*)::integer
      into v_confirmed
      from public.entries e
     where e.list_id = v_list.id
       and e.status = 'confirmed';

    if v_confirmed < v_list.capacity then
      v_status := 'confirmed';
    else
      v_status := 'waitlisted';
    end if;
  end if;

  insert into public.entries (list_id, user_id, name, name_key, status)
  values (v_list.id, v_uid, v_name, v_name_key, v_status)
  returning * into v_inserted;

  return pg_catalog.jsonb_build_object(
    'id', v_inserted.id,
    'name', v_inserted.name,
    'status', v_inserted.status,
    'is_mine', true
  );
end;
$$;

create or replace function public.rename_entry(p_entry_id uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_list_id uuid;
  v_entry public.entries%rowtype;
  v_name text;
  v_name_key text;
  v_updated public.entries%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'NOT_ALLOWED' using errcode = 'P0001';
  end if;

  if p_entry_id is null then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select e.list_id
    into v_list_id
    from public.entries e
   where e.id = p_entry_id;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Invariant 3: lock parent list row first.
  perform 1
     from public.lists l
    where l.id = v_list_id
    for update;

  select *
    into v_entry
    from public.entries e
   where e.id = p_entry_id
     and e.list_id = v_list_id;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_entry.user_id <> v_uid then
    raise exception 'NOT_ALLOWED' using errcode = 'P0001';
  end if;

  v_name := public.clean_display_text(p_name);
  if pg_catalog.char_length(v_name) < 1 or pg_catalog.char_length(v_name) > 40 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  v_name_key := public.normalize_name_key(v_name);

  if exists (
    select 1
      from public.entries e
     where e.list_id = v_list_id
       and e.name_key = v_name_key
       and e.id <> v_entry.id
  ) then
    raise exception 'NAME_TAKEN' using errcode = 'P0001';
  end if;

  update public.entries
     set name = v_name,
         name_key = v_name_key
   where id = v_entry.id
  returning * into v_updated;

  return pg_catalog.jsonb_build_object(
    'id', v_updated.id,
    'name', v_updated.name,
    'status', v_updated.status,
    'is_mine', true
  );
end;
$$;

create or replace function public.leave_list(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_slug text;
  v_list public.lists%rowtype;
  v_deleted integer;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'NOT_ALLOWED' using errcode = 'P0001';
  end if;

  v_slug := pg_catalog.btrim(coalesce(p_slug, ''));
  if v_slug = '' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Invariant 3: lock list row first.
  select *
    into v_list
    from public.lists l
   where l.slug = v_slug
   for update;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  delete from public.entries
   where list_id = v_list.id
     and user_id = v_uid;

  get diagnostics v_deleted = row_count;

  -- Invariant 5: fill every vacant slot in the same transaction, lowest seq first.
  perform public.promote_waitlist(v_list.id, v_list.capacity);

  return pg_catalog.jsonb_build_object('removed', v_deleted > 0);
end;
$$;

create or replace function public.update_list(
  p_slug text,
  p_title text,
  p_description text,
  p_capacity integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_slug text;
  v_title text;
  v_description text;
  v_list public.lists%rowtype;
  v_confirmed integer;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'NOT_ALLOWED' using errcode = 'P0001';
  end if;

  v_slug := pg_catalog.btrim(coalesce(p_slug, ''));
  if v_slug = '' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Invariant 3: lock list row first.
  select *
    into v_list
    from public.lists l
   where l.slug = v_slug
   for update;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_list.owner_id <> v_uid then
    raise exception 'NOT_ALLOWED' using errcode = 'P0001';
  end if;

  v_title := public.clean_display_text(p_title);
  v_description := pg_catalog.btrim(coalesce(p_description, ''));

  if pg_catalog.char_length(v_title) < 1 or pg_catalog.char_length(v_title) > 80 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  if pg_catalog.char_length(v_description) > 300 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  if p_capacity is not null and p_capacity <= 0 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  if p_capacity is not null then
    select count(*)::integer
      into v_confirmed
      from public.entries e
     where e.list_id = v_list.id
       and e.status = 'confirmed';

    if p_capacity < v_confirmed then
      raise exception 'CAPACITY_TOO_LOW' using errcode = 'P0001';
    end if;
  end if;

  update public.lists
     set title = v_title,
         description = v_description,
         capacity = p_capacity
   where id = v_list.id;

  -- Invariant 5: raising capacity or making it unlimited promotes waitlisted entries.
  perform public.promote_waitlist(v_list.id, p_capacity);

  return pg_catalog.jsonb_build_object(
    'slug', v_list.slug,
    'title', v_title,
    'description', v_description,
    'capacity', p_capacity
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Function execute privileges (Invariant 2)
-- ---------------------------------------------------------------------------

revoke execute on function public.clean_display_text(text) from public, anon, authenticated;
revoke execute on function public.normalize_name_key(text) from public, anon, authenticated;
revoke execute on function public.entries_compute_name_key() from public, anon, authenticated;
revoke execute on function public.promote_waitlist(uuid, integer) from public, anon, authenticated;
revoke execute on function public.broadcast_list_changed() from public, anon, authenticated;
revoke execute on function public.broadcast_entry_list_changed() from public, anon, authenticated;

revoke execute on function public.create_list(text, text, integer, uuid) from public, anon, authenticated;
revoke execute on function public.get_list(text) from public, anon, authenticated;
revoke execute on function public.join_list(text, text) from public, anon, authenticated;
revoke execute on function public.rename_entry(uuid, text) from public, anon, authenticated;
revoke execute on function public.leave_list(text) from public, anon, authenticated;
revoke execute on function public.update_list(text, text, text, integer) from public, anon, authenticated;

grant execute on function public.get_list(text) to anon, authenticated;
grant execute on function public.create_list(text, text, integer, uuid) to authenticated;
grant execute on function public.join_list(text, text) to authenticated;
grant execute on function public.rename_entry(uuid, text) to authenticated;
grant execute on function public.leave_list(text) to authenticated;
grant execute on function public.update_list(text, text, text, integer) to authenticated;
