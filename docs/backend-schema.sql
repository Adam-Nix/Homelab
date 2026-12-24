-- Proposed PostgreSQL schema (15 or later) for the service behind docs/openapi.json.
-- A starting point, not a migration. Checked by loading it into an empty database.

create extension if not exists citext;
create extension if not exists pg_trgm;

create type visibility as enum ('public', 'link', 'private');
create type finish as enum ('charcoal', 'beige', 'blueprint', 'oxide');
create type stop_reason as enum (
  'too-much-upkeep', 'too-heavy', 'unreliable', 'found-better',
  'not-needed', 'too-hard-for-household', 'security-worry', 'other'
);
create type notification_kind as enum ('copied', 'followed', 'invite-used');

-- People ---------------------------------------------------------------------

create table people (
  id             uuid primary key default gen_random_uuid(),
  handle         citext not null unique
                 check (handle::text ~ '^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])$'),
  display_name   text not null check (char_length(display_name) between 2 and 40),
  bio            text not null default '' check (char_length(bio) <= 400),
  -- Only for signing in and the weekly e-mail. Never shown to anyone else.
  email          citext unique,
  role           text not null default 'member' check (role in ('member', 'moderator')),
  invited_by     uuid references people on delete set null,
  invite_code    text not null unique,
  finishes_unlocked boolean not null default false,
  notify         jsonb not null default '{"copied":true,"followed":true,"invite-used":true,"weeklyRoundupEmail":false,"push":false}',
  joined_at      timestamptz not null default now()
);

-- Handles of deleted accounts, so nobody can take over an old address.
create table retired_handles (
  handle     citext primary key,
  retired_at timestamptz not null default now()
);

create table passkeys (
  credential_id bytea primary key,
  person_id     uuid not null references people on delete cascade,
  public_key    bytea not null,
  sign_count    bigint not null default 0,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index on passkeys (person_id);

-- Only hashes are stored, so a leaked database cannot be used to sign in.
create table sessions (
  token_hash bytea primary key,
  person_id  uuid not null references people on delete cascade,
  csrf_token text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on sessions (person_id);
create index on sessions (expires_at);

create table sign_in_challenges (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('passkey-register', 'passkey-sign-in', 'email-link')),
  secret_hash bytea not null,
  -- Handle, name, invite code or address needed to finish. Deleted with the row.
  payload    jsonb not null default '{}',
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index on sign_in_challenges (expires_at);

-- Catalogue ------------------------------------------------------------------

create table apps (
  id           uuid primary key default gen_random_uuid(),
  -- Null for an app somebody typed in. Those belong to one person and have no page.
  slug         text unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  created_by   uuid references people on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  summary      text not null default '' check (char_length(summary) <= 160),
  description  text not null default '',
  category     text not null,
  cable        text not null,
  caution      text check (caution in ('password-manager', 'remote-access')),
  official_url text check (official_url ~ '^https://'),
  images       text[] not null default '{}',
  check ((slug is null) = (created_by is not null))
);
create index on apps using gin (name gin_trgm_ops);
create index on apps (category) where slug is not null;
create index on apps (created_by) where created_by is not null;

-- Racks ----------------------------------------------------------------------

create table racks (
  person_id  uuid primary key references people on delete cascade,
  visibility visibility not null default 'private',
  finish     finish not null default 'charcoal',
  link_key   text not null,
  -- Raised by every change. It is the ETag, and what If-Match is compared with.
  version    bigint not null default 1,
  -- Set by a moderator. Only the owner still sees the rack.
  hidden_at  timestamptz,
  updated_at timestamptz not null default now()
);
create index racks_listed on racks (updated_at desc, person_id)
  where visibility = 'public' and hidden_at is null;

create table hardware (
  id         uuid primary key default gen_random_uuid(),
  person_id  uuid not null references racks on delete cascade,
  position   smallint not null check (position between 0 and 11),
  kind       text not null,
  system     text not null,
  memory_gb  integer check (memory_gb between 1 and 4096),
  storage_tb numeric(7, 2) check (storage_tb between 0 and 10000),
  unique (person_id, position) deferrable initially deferred
);
create index on hardware (kind, person_id);

create table rack_items (
  id          uuid primary key default gen_random_uuid(),
  person_id   uuid not null references racks on delete cascade,
  app_id      uuid not null references apps,
  -- Top of the rack first.
  position    integer not null,
  note        text not null default '' check (char_length(note) <= 280),
  credited_to uuid references people on delete set null,
  added_at    timestamptz not null default now(),
  unique (person_id, app_id),
  unique (person_id, position) deferrable initially deferred
);
create index on rack_items (app_id, person_id);
create index on rack_items (added_at);
create index on rack_items (credited_to) where credited_to is not null;

create table stopped_items (
  id           uuid primary key default gen_random_uuid(),
  -- The id the item had in rack_items. Undo puts it back under this id: waiting edits and reports
  -- point at it.
  old_item_id  uuid not null,
  person_id    uuid not null references racks on delete cascade,
  app_id       uuid not null references apps,
  reason       stop_reason,
  note         text not null default '' check (char_length(note) <= 280),
  moved_to     uuid references apps,
  -- What undo needs to put the app back as it was.
  old_position integer not null,
  old_note     text not null default '',
  old_added_at timestamptz not null,
  old_credited_to uuid references people on delete set null,
  stopped_at   timestamptz not null default now(),
  unique (person_id, app_id)
);
create index on stopped_items (app_id);
create index on stopped_items (moved_to) where moved_to is not null;
create index on stopped_items (stopped_at);

-- A typed-in app goes with the person who typed it. The service never lets anyone else point at
-- one; if that happened anyway, this removes the other person's entry instead of stopping the
-- owner from deleting their account. Catalogue apps that are in use still cannot be deleted.
create function drop_uses_of_typed_app() returns trigger language plpgsql as $$
begin
  update racks set version = version + 1
   where person_id <> old.created_by
     and person_id in (select person_id from rack_items where app_id = old.id
                       union select person_id from stopped_items where old.id in (app_id, moved_to));
  delete from rack_items where app_id = old.id;
  delete from stopped_items where app_id = old.id;
  update stopped_items set moved_to = null where moved_to = old.id;
  return old;
end $$;
create trigger typed_app_goes before delete on apps
  for each row when (old.slug is null) execute function drop_uses_of_typed_app();

create table rack_changes (
  id        uuid primary key default gen_random_uuid(),
  person_id uuid not null references racks on delete cascade,
  kind      text not null check (kind in ('added', 'stopped', 'hardware')),
  app_id    uuid references apps on delete cascade,
  at        timestamptz not null default now(),
  check ((kind = 'hardware') = (app_id is null))
);
create index on rack_changes (person_id, at desc);

-- Between people -------------------------------------------------------------

create table wants (
  id        uuid primary key default gen_random_uuid(),
  person_id uuid not null references people on delete cascade,
  app_id    uuid not null references apps on delete cascade,
  seen_with uuid references people on delete set null,
  saved_at  timestamptz not null default now(),
  unique (person_id, app_id)
);

create table follows_people (
  follower uuid not null references people on delete cascade,
  followed uuid not null references people on delete cascade,
  since    timestamptz not null default now(),
  primary key (follower, followed),
  check (follower <> followed)
);
create index on follows_people (followed);

create table follows_apps (
  person_id uuid not null references people on delete cascade,
  app_id    uuid not null references apps on delete cascade,
  primary key (person_id, app_id)
);

create table hidden_people (
  person_id uuid not null references people on delete cascade,
  other_id  uuid not null references people on delete cascade,
  kind      text not null check (kind in ('blocked', 'muted')),
  primary key (person_id, other_id, kind),
  check (person_id <> other_id)
);
create index on hidden_people (other_id) where kind = 'blocked';

create table notifications (
  id        uuid primary key default gen_random_uuid(),
  person_id uuid not null references people on delete cascade,
  kind      notification_kind not null,
  actor_id  uuid not null references people on delete cascade,
  app_id    uuid references apps on delete cascade,
  -- To the millisecond: the browser sends it back as "read up to here", and only has milliseconds.
  at        timestamptz(3) not null default now(),
  read_at   timestamptz
);
create index on notifications (person_id, at desc);
create index on notifications (person_id) where read_at is null;

create table push_subscriptions (
  endpoint   text primary key check (endpoint ~ '^https://'),
  person_id  uuid not null references people on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index on push_subscriptions (person_id);

create table reports (
  id          uuid primary key default gen_random_uuid(),
  reporter    uuid references people on delete set null,
  about       uuid not null references people on delete cascade,
  -- Not a foreign key: the report keeps pointing at an item while it is out of the rack, and finds
  -- it again if it is put back.
  item_id     uuid,
  -- Kept when the app leaves the rack. Null when the report is about the whole rack.
  app_name    text,
  reason      text not null,
  detail      text not null default '' check (char_length(detail) <= 280),
  status      text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  reported_at timestamptz not null default now(),
  decided_by  uuid references people on delete set null,
  decided_at  timestamptz
);
create index on reports (reported_at) where status = 'open';

-- Workings -------------------------------------------------------------------

create table idempotent_replies (
  person_id   uuid not null references people on delete cascade,
  key         text not null check (char_length(key) <= 200),
  -- Operation, path and a hash of the body, so a reused key cannot hide a different request.
  fingerprint bytea not null,
  status      smallint not null,
  etag        text,
  body        jsonb,
  created_at  timestamptz not null default now(),
  primary key (person_id, key)
);
create index on idempotent_replies (created_at);

-- Rebuilt every night. Only rows at or above the minimum are ever sent out.
create table app_figures (
  app_id     uuid not null references apps on delete cascade,
  figure     text not null check (figure in ('racks', 'often-with', 'moved-from', 'moved-to', 'stop-reason')),
  -- The other app or the reason. Empty for a plain count.
  subject    text not null default '',
  value      integer not null check (value >= 0),
  basis      integer not null check (basis >= value),
  made_at    timestamptz not null default now(),
  primary key (app_id, figure, subject)
);

create table roundups (
  person_id  uuid not null references people on delete cascade,
  week_start date not null,
  contents   jsonb not null,
  emailed_at timestamptz,
  primary key (person_id, week_start)
);

-- The racks that may be listed, counted or compared. Read through this and the
-- rule cannot be forgotten in one place.
create view listed_racks as
  select * from racks where visibility = 'public' and hidden_at is null;
