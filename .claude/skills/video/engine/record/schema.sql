-- The database behind experience/. The owner of the Neon project runs this once; an empty line ends a statement.
-- :password is the password of the role "harness", the only one whose key lies on the team's Macs.

create table records (
  path text primary key check (path ~ '^(videos|retrospectives|handoffs)/[^/]+\.(md|json)$'),
  body text not null,
  version integer not null default 1 check (version > 0),
  changed_by text not null,
  changed_at timestamptz not null default now()
);

create table records_before (
  path text not null,
  body text not null,
  version integer not null,
  changed_by text not null,
  changed_at timestamptz not null,
  primary key (path, version)
);

-- Keeps the text that is replaced, and refuses a change that was made from an older text.
create function keep_before() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.path <> old.path or new.version <> old.version + 1 then
    raise exception 'version % of % does not follow version %', new.version, old.path, old.version;
  end if;
  insert into records_before values (old.path, old.body, old.version, old.changed_by, old.changed_at);
  new.changed_at := now();
  return new;
end $$;

create trigger keep_before before update on records for each row execute function keep_before();

-- Keeps the text of a deleted record. The team's key can neither change nor delete what is kept, so a deletion can be taken back.
create function keep_removed() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into records_before values (old.path, old.body, old.version, old.changed_by, old.changed_at);
  return old;
end $$;

create trigger keep_removed before delete on records for each row execute function keep_removed();

-- A record that comes back after a deletion goes on counting, so that no kept version is met twice.
create function count_on() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.version := coalesce((select max(version) from records_before where path = new.path), 0) + 1;
  return new;
end $$;

create trigger count_on before insert on records for each row execute function count_on();

revoke create on schema public from public;

revoke execute on function keep_before(), keep_removed(), count_on() from public;

create role harness login password :password;

grant usage on schema public to harness;

grant select, insert, delete on records to harness;

grant update (body, version, changed_by) on records to harness;

grant select on records_before to harness;
