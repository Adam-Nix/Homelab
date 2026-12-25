-- Which passkey a session was started with, so that signing out everywhere else can spare it.
alter table sessions add column passkey_id text references passkeys on delete set null;
create index on sessions (passkey_id) where passkey_id is not null;

-- Only so many devices are kept for each person: the newest ones.
alter table push_subscriptions add column added_at timestamptz(3) not null default now();

-- Whole racks are no longer kept as replies. An emptied one is looked up again when it is asked for.
update replies set body = '' where char_length(body) > 200;

-- Names stand on one line and run the usual way, as `oneLine` in the contract has it. A name that would
-- not come through the contract would fail every reply it is in.
create function one_line(name text) returns text language sql immutable as $$
  select btrim(regexp_replace(
    regexp_replace(name, '[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]', '', 'g'),
    '[\u0001-\u0020\u007F-\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+', ' ', 'g'))
$$;
with cleaned as (
  select id, case when char_length(one_line(display_name)) < 2 then handle else one_line(display_name) end as name
    from people where display_name <> one_line(display_name)
)
update people p set display_name = c.name, search = one_line(p.search) || E'\n' || p.search
  from cleaned c where c.id = p.id;
with cleaned as (
  select id, coalesce(nullif(one_line(name), ''), 'App') as name
    from apps where created_by is not null and name <> one_line(name)
)
update apps a set name = c.name, search = one_line(a.search),
    search_name = coalesce(nullif(one_line(a.search_name), ''), 'app')
  from cleaned c where c.id = a.id;
drop function one_line(text);
