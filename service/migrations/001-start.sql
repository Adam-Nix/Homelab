-- PostgreSQL 15 or later. Ids are text: opaque to everyone, and a badly formed one is simply not
-- found. Times are to the millisecond, because the browser sends some of them back and has no more.

-- A person and their rack. There is one of each, so they share a row, and locking it is enough to
-- let one change to a rack happen at a time.
create table people (
  id            text primary key,
  handle        text not null unique check (handle ~ '^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])$'),
  display_name  text not null check (char_length(display_name) between 2 and 40),
  bio           text not null default '' check (char_length(bio) <= 400),
  -- Handle, name and bio in lower case and without accents.
  search        text not null,
  -- In lower case. For signing in and the weekly e-mail, and never shown to anyone else.
  email         text unique check (email = lower(email)),
  moderator     boolean not null default false,
  -- Made-up people, for trying the service out. A real one has none.
  sample        boolean not null default false,
  notify        jsonb not null,
  invite_code   text not null unique,
  invites_used  integer not null default 0,
  was_invited   boolean not null default false,
  joined_at     timestamptz(3) not null,
  -- The last week whose roundup was sent to them.
  roundup_week  date,

  visibility    text not null check (visibility in ('public', 'link', 'private')),
  finish        text not null check (finish in ('charcoal', 'beige', 'blueprint', 'oxide')),
  hardware      jsonb not null default '[]',
  link_key      text not null,
  -- Goes up with every change. The ETag is made from it.
  version       integer not null default 1,
  -- Set by a moderator. Only the owner still sees the rack.
  hidden_at     timestamptz(3),
  updated_at    timestamptz(3) not null
);
create index people_listed on people (updated_at desc, handle)
  where visibility = 'public' and hidden_at is null;

-- Handles of deleted accounts, so that nobody can take over an old address.
create table retired_handles (
  handle     text primary key,
  retired_at timestamptz(3) not null
);

-- Signing in -----------------------------------------------------------------

create table passkeys (
  id         text primary key,
  person_id  text not null references people on delete cascade,
  public_key bytea not null,
  counter    bigint not null,
  transports text[] not null default '{}',
  created_at timestamptz(3) not null
);
create index on passkeys (person_id);

create table passkey_challenges (
  id         text primary key,
  kind       text not null check (kind in ('register', 'sign-in')),
  challenge  text not null,
  sign_up    jsonb,
  expires_at timestamptz(3) not null
);

-- Only hashes of what signs somebody in are kept, so that a copy of the database cannot.
create table email_links (
  token_hash bytea primary key,
  email      text not null,
  sign_up    jsonb,
  next       text not null,
  expires_at timestamptz(3) not null
);
create index on email_links (email);

create table sessions (
  token_hash bytea primary key,
  person_id  text not null references people on delete cascade,
  csrf       text not null,
  expires_at timestamptz(3) not null
);
create index on sessions (person_id);

-- Catalogue ------------------------------------------------------------------

create table apps (
  id           text primary key,
  -- Null for an app somebody typed in. That one is theirs alone and has no page.
  slug         text unique,
  created_by   text references people on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  summary      text not null default '' check (char_length(summary) <= 160),
  category     text not null,
  cable        text not null,
  caution      text,
  description  text not null default '',
  official_url text,
  images       text[] not null default '{}',
  similar_to   text[] not null default '{}',
  search_name  text not null,
  search       text not null,
  check ((slug is null) = (created_by is not null))
);
create index on apps (created_by) where created_by is not null;

-- Racks ----------------------------------------------------------------------

create table rack_items (
  id          text primary key,
  person_id   text not null references people on delete cascade,
  app_id      text not null references apps,
  -- Smallest at the top. New apps go above the rest, so it may be negative.
  position    integer not null,
  note        text not null default '' check (char_length(note) <= 280),
  credited_to text references people on delete set null,
  added_at    timestamptz(3) not null,
  unique (person_id, app_id),
  unique (person_id, position) deferrable initially deferred
);
create index on rack_items (app_id);
create index on rack_items (credited_to) where credited_to is not null;

create table stopped_items (
  id              text primary key,
  person_id       text not null references people on delete cascade,
  app_id          text not null references apps,
  reason          text,
  note            text not null default '' check (char_length(note) <= 280),
  moved_to        text references apps on delete set null,
  stopped_at      timestamptz(3) not null,
  -- What undo needs. The item comes back under its old id, which waiting edits and reports point at.
  old_id          text not null,
  old_index       integer not null,
  old_note        text not null default '',
  old_added_at    timestamptz(3) not null,
  old_credited_to text references people on delete set null,
  unique (person_id, app_id)
);
create index on stopped_items (app_id);
create index on stopped_items (moved_to) where moved_to is not null;
create index on stopped_items (old_credited_to) where old_credited_to is not null;

create table hardware_changes (
  id        text primary key,
  person_id text not null references people on delete cascade,
  at        timestamptz(3) not null
);
create index on hardware_changes (person_id, at desc);

-- A typed-in app goes with whoever typed it. The service lets nobody else point at one. If that
-- happened all the same, this removes the entry instead of stopping its owner from leaving.
create function drop_uses_of_typed_app() returns trigger language plpgsql as $$
begin
  update people set version = version + 1
   where id <> old.created_by
     and id in (select person_id from rack_items where app_id = old.id
                union select person_id from stopped_items where app_id = old.id);
  delete from rack_items where app_id = old.id;
  delete from stopped_items where app_id = old.id;
  return old;
end $$;
create trigger typed_app_goes before delete on apps
  for each row when (old.slug is null) execute function drop_uses_of_typed_app();

-- Between people -------------------------------------------------------------

create table wants (
  id        text primary key,
  person_id text not null references people on delete cascade,
  app_id    text not null references apps on delete cascade,
  seen_with text references people on delete set null,
  saved_at  timestamptz(3) not null,
  unique (person_id, app_id)
);
create index on wants (app_id);
create index on wants (seen_with) where seen_with is not null;

create table follows_people (
  follower text not null references people on delete cascade,
  followed text not null references people on delete cascade,
  -- The order they were followed in.
  place    bigint generated always as identity,
  primary key (follower, followed),
  check (follower <> followed)
);
create index on follows_people (followed);

create table follows_apps (
  person_id text not null references people on delete cascade,
  app_id    text not null references apps on delete cascade,
  place     bigint generated always as identity,
  primary key (person_id, app_id)
);
create index on follows_apps (app_id);

create table hidden_people (
  person_id text not null references people on delete cascade,
  other_id  text not null references people on delete cascade,
  kind      text not null check (kind in ('blocked', 'muted')),
  place     bigint generated always as identity,
  primary key (person_id, other_id, kind),
  check (person_id <> other_id)
);
create index on hidden_people (other_id);

-- One row for each thing that happened. They are grouped when they are read.
create table notifications (
  id        text primary key,
  person_id text not null references people on delete cascade,
  kind      text not null check (kind in ('copied', 'followed', 'invite-used')),
  actor_id  text not null references people on delete cascade,
  app_id    text references apps on delete cascade,
  at        timestamptz(3) not null,
  read      boolean not null default false,
  place     bigint generated always as identity
);
create index on notifications (person_id, at desc);
create index on notifications (actor_id);
create index on notifications (app_id) where app_id is not null;

create table push_subscriptions (
  id        text primary key,
  person_id text not null references people on delete cascade,
  endpoint  text not null unique check (endpoint ~ '^https://'),
  p256dh    text not null,
  auth      text not null
);
create index on push_subscriptions (person_id);

create table reports (
  id          text primary key,
  reporter    text references people on delete set null,
  about       text not null references people on delete cascade,
  -- Not a reference: it keeps pointing at an item that is out of the rack, and finds it again when
  -- the item is put back. Null when the report is about the whole rack.
  item_id     text,
  app_name    text,
  reason      text not null,
  detail      text not null default '',
  status      text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  reported_at timestamptz(3) not null,
  -- Who decided what, and when.
  action      text,
  decided_by  text references people on delete set null,
  decided_at  timestamptz(3)
);
create index on reports (about);
create index on reports (reporter);
create index on reports (decided_by);

-- Figures --------------------------------------------------------------------
-- A copy of the public racks, made once a night. Every figure is worked out from it, so that nobody
-- can watch a number move and connect it to one person. A deleted account leaves it at once.

create table counted_racks (
  person_id text primary key references people on delete cascade,
  apps      integer not null
);
create table counted_items (
  person_id text not null references counted_racks on delete cascade,
  app_id    text not null references apps on delete cascade,
  added_at  timestamptz(3) not null,
  primary key (person_id, app_id)
);
create index on counted_items (app_id);
create table counted_stops (
  person_id  text not null references counted_racks on delete cascade,
  app_id     text not null references apps on delete cascade,
  reason     text,
  moved_to   text references apps on delete set null,
  stopped_at timestamptz(3) not null,
  primary key (person_id, app_id)
);
create index on counted_stops (app_id);
create index on counted_stops (moved_to) where moved_to is not null;

-- Workings -------------------------------------------------------------------

-- Replies to requests that may be repeated, kept for a day.
create table replies (
  person_id   text not null references people on delete cascade,
  key         text not null check (char_length(key) <= 200),
  -- A hash of the operation, path and body, so that a key cannot be used for something else.
  fingerprint bytea not null,
  status      integer not null,
  etag        text,
  body        text,
  created_at  timestamptz(3) not null,
  primary key (person_id, key)
);
create index on replies (created_at);

-- What each regular job was last done for, so that a restart does not repeat it.
create table jobs (
  name     text primary key,
  done_for text not null
);

-- Made by the service when it first starts, such as the keys that sign push messages.
create table service_keys (
  name  text primary key,
  value jsonb not null
);

-- Shared answers -------------------------------------------------------------

-- The one rule for opening a rack without its key, and for being told somebody's name.
create function may_see(viewer text, owner people) returns boolean language sql stable as $$
  select owner.id is not distinct from viewer
      or (owner.visibility = 'public' and owner.hidden_at is null
          and not exists (select 1 from hidden_people h
                           where h.person_id = owner.id and h.other_id = viewer and h.kind = 'blocked'))
$$;

-- True when the viewer has hidden this person, or been blocked by them.
create function set_apart(viewer text, other people) returns boolean language sql stable as $$
  select exists (select 1 from hidden_people h
                  where (h.person_id = viewer and h.other_id = other.id)
                     or (h.person_id = other.id and h.other_id = viewer and h.kind = 'blocked'))
$$;

create function person_ref(p people) returns json language sql stable as $$
  select case when p.id is not null then
    json_build_object('handle', p.handle, 'displayName', p.display_name, 'sample', p.sample) end
$$;

create function app_ref(a apps) returns json language sql stable as $$
  select case when a.id is not null then
    json_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'summary', a.summary,
                      'category', a.category, 'cable', a.cable, 'caution', a.caution) end
$$;
