alter table users add column token_version int not null default 1;
create table login_attempts(email text primary key, count int not null default 1, window_start timestamptz not null default now());
grant select, insert, update, delete on login_attempts to pos_app;