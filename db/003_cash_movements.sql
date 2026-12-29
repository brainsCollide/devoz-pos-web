create table if not exists cash_movements(
  tenant_id uuid not null,
  id uuid not null,
  shift_id uuid not null,
  type text not null check(type in('in','out')),
  amount int not null check(amount>0),
  reason text not null check(char_length(btrim(reason)) between 1 and 200),
  created_at timestamptz not null,
  primary key(tenant_id,id),
  foreign key(tenant_id,shift_id) references shifts(tenant_id,id)
);
create index if not exists cash_movements_shift_idx on cash_movements(tenant_id,shift_id);
alter table cash_movements enable row level security;
do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='cash_movements' and policyname='iso'
  ) then
    create policy iso on cash_movements using (tenant_id = nullif(current_setting('app.tenant',true),'')::uuid);
  end if;
  if exists (select 1 from pg_roles where rolname = 'pos_app') then
    grant select, insert on cash_movements to pos_app;
  end if;
end $$;
