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

revoke create on schema public from public;

revoke execute on function keep_before() from public;

create role harness login password :password;

grant usage on schema public to harness;

grant select, insert on records to harness;

grant update (body, version, changed_by) on records to harness;

grant select on records_before to harness;
