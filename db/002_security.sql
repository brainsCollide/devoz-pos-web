alter table users add column if not exists token_version int not null default 1;
create table if not exists login_attempts(email text primary key, count int not null default 1, window_start timestamptz not null default now());
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'pos_app') then
    grant select, insert, update, delete on login_attempts to pos_app;
  end if;
end $$;
