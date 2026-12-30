-- 010: batas percobaan pendaftaran akun owner per alamat IP.
create table if not exists register_attempts(
  ip text primary key,
  count int not null default 1,
  window_start timestamptz not null default now()
);
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'pos_app') then
    grant select, insert, update on register_attempts to pos_app;
  end if;
end $$;
