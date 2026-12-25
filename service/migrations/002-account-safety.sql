-- Which passkey a session was started with, so that signing out everywhere else can spare it.
alter table sessions add column passkey_id text references passkeys on delete set null;
create index on sessions (passkey_id) where passkey_id is not null;

-- Only so many devices are kept for each person: the newest ones.
alter table push_subscriptions add column added_at timestamptz(3) not null default now();

-- Whole racks are no longer kept as replies. An emptied one is looked up again when it is asked for.
update replies set body = '' where char_length(body) > 200;
