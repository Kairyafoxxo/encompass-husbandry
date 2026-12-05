-- Encompass Husbandry: partner sync (v0.2)
--
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.
-- It is safe to run again: every statement checks before it creates.
--
-- What it makes:
--   collections  one shared collection (Kairya + partner)
--   members      who is in each collection, with their display name and photo
--   invites      one-time invite codes, only reachable through the join function
--   records      every animal, rack and log entry, as JSON, one row each
--   photos       a private storage bucket, readable only by members of the collection
--
-- Row level security is on for every table: a signed-in person can only see and change
-- rows of collections they belong to. Nobody signed out can see anything.

-- ---------- tables ----------

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My collection',
  created_by uuid not null default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  collection_id uuid not null references public.collections (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'keeper' check (role in ('owner', 'keeper')),
  display_name text not null default '',
  photo_path text,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection_id, user_id)
);
create index if not exists members_user_idx on public.members (user_id);

create table if not exists public.invites (
  code text primary key,
  collection_id uuid not null references public.collections (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz
);

-- kind is 'animal', 'rack' or 'event'. data is the record exactly as the app stores it
-- (photos are not inside it; animals carry a photoPath into the photos bucket instead).
-- Deletes are kept as deleted = true so the other phone learns about them.
create table if not exists public.records (
  collection_id uuid not null references public.collections (id) on delete cascade,
  kind text not null check (kind in ('animal', 'rack', 'event')),
  id text not null,
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid default auth.uid(),
  primary key (collection_id, kind, id)
);
create index if not exists records_pull_idx on public.records (collection_id, updated_at);

-- The server stamps every change, so both phones agree on the order of edits.
create or replace function public.stamp_change() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  if tg_table_name = 'records' then
    new.updated_by := coalesce(auth.uid(), new.updated_by);
  end if;
  return new;
end $$;

drop trigger if exists records_stamp on public.records;
create trigger records_stamp before insert or update on public.records
  for each row execute function public.stamp_change();

drop trigger if exists members_stamp on public.members;
create trigger members_stamp before insert or update on public.members
  for each row execute function public.stamp_change();

-- ---------- membership helper ----------

-- security definer so policies can ask "is this person a member?" without looping through RLS.
create or replace function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where m.collection_id = cid and m.user_id = auth.uid());
$$;

-- ---------- row level security ----------

alter table public.collections enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.records enable row level security;

drop policy if exists "members read collection" on public.collections;
create policy "members read collection" on public.collections
  for select to authenticated using (public.is_member(id));

drop policy if exists "members rename collection" on public.collections;
create policy "members rename collection" on public.collections
  for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists "members see each other" on public.members;
create policy "members see each other" on public.members
  for select to authenticated using (public.is_member(collection_id));

drop policy if exists "edit own member row" on public.members;
create policy "edit own member row" on public.members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- People may change only their own name and photo, never their role.
revoke update on public.members from anon, authenticated;
grant update (display_name, photo_path) on public.members to authenticated;

drop policy if exists "leave a collection" on public.members;
create policy "leave a collection" on public.members
  for delete to authenticated using (user_id = auth.uid());

-- invites: no policies on purpose. Only the functions below can read or write them.

drop policy if exists "members read records" on public.records;
create policy "members read records" on public.records
  for select to authenticated using (public.is_member(collection_id));

drop policy if exists "members add records" on public.records;
create policy "members add records" on public.records
  for insert to authenticated with check (public.is_member(collection_id));

drop policy if exists "members change records" on public.records;
create policy "members change records" on public.records
  for update to authenticated using (public.is_member(collection_id)) with check (public.is_member(collection_id));

-- No delete policy: the app marks rows deleted instead, so nothing is lost by accident.

-- ---------- functions the app calls ----------

-- Makes a new collection and adds the caller as its owner. Returns the collection id.
create or replace function public.create_collection(p_name text, p_display_name text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into collections (name, created_by) values (coalesce(nullif(trim(p_name), ''), 'My collection'), auth.uid())
    returning id into cid;
  insert into members (collection_id, user_id, role, display_name) values (cid, auth.uid(), 'owner', coalesce(p_display_name, ''));
  return cid;
end $$;

-- Makes a one-time invite code for a collection the caller belongs to. Valid for 7 days.
create or replace function public.create_invite(p_collection uuid)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_member(p_collection) then raise exception 'Not a member of this collection'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into invites (code, collection_id, created_by) values (c, p_collection, auth.uid());
  return c;
end $$;

-- Joins the collection behind an invite code. Returns the collection id.
create or replace function public.join_collection(p_code text, p_display_name text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into inv from invites where code = upper(trim(p_code)) for update;
  if not found then raise exception 'That invite link is not valid'; end if;
  if exists (select 1 from members where collection_id = inv.collection_id and user_id = auth.uid()) then
    return inv.collection_id;
  end if;
  if inv.used_by is not null then raise exception 'That invite link has already been used'; end if;
  if inv.expires_at < now() then raise exception 'That invite link has expired. Ask for a new one'; end if;
  update invites set used_by = auth.uid(), used_at = now() where code = inv.code;
  insert into members (collection_id, user_id, role, display_name) values (inv.collection_id, auth.uid(), 'keeper', coalesce(p_display_name, ''));
  return inv.collection_id;
end $$;

revoke all on function public.create_collection(text, text) from public, anon;
revoke all on function public.create_invite(uuid) from public, anon;
revoke all on function public.join_collection(text, text) from public, anon;
grant execute on function public.create_collection(text, text) to authenticated;
grant execute on function public.create_invite(uuid) to authenticated;
grant execute on function public.join_collection(text, text) to authenticated;

-- ---------- live updates ----------

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'records') then
    alter publication supabase_realtime add table public.records;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'members') then
    alter publication supabase_realtime add table public.members;
  end if;
end $$;

-- ---------- photo storage ----------
-- Private bucket. Files live at <collection id>/<file>.jpg, so the first folder decides who may see them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.photo_collection(path text) returns uuid
language plpgsql immutable as $$
begin
  return (split_part(path, '/', 1))::uuid;
exception when others then
  return null;
end $$;

drop policy if exists "members read photos" on storage.objects;
create policy "members read photos" on storage.objects
  for select to authenticated using (bucket_id = 'photos' and public.is_member(public.photo_collection(name)));

drop policy if exists "members add photos" on storage.objects;
create policy "members add photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'photos' and public.is_member(public.photo_collection(name)));

drop policy if exists "members replace photos" on storage.objects;
create policy "members replace photos" on storage.objects
  for update to authenticated using (bucket_id = 'photos' and public.is_member(public.photo_collection(name)));

drop policy if exists "members remove photos" on storage.objects;
create policy "members remove photos" on storage.objects
  for delete to authenticated using (bucket_id = 'photos' and public.is_member(public.photo_collection(name)));
