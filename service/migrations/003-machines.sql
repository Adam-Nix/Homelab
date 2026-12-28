-- Which of the person's machines an app runs on: an id from `people.hardware`, or nothing. It may name
-- one that was taken off the list since, so that undoing that puts the app back on it.
alter table rack_items add column host_id text check (char_length(host_id) <= 64);
alter table stopped_items add column old_host_id text;
