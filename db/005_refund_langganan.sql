-- Refund order lunas, langganan + masa tenggang, dan waktu terjadinya void.
create table if not exists refunds(
  tenant_id uuid not null,
  id uuid not null,
  order_id uuid not null,
  outlet_id uuid not null,
  shift_id uuid,
  device_id uuid constraint refunds_device_id_fkey references devices(id),
  employee_id uuid not null,
  approved_by uuid not null,
  method text not null check(method in('cash','qris','transfer')),
  amount int not null check(amount>0),
  stock text not null default 'discard' check(stock in('return','discard')),
  reason text not null check(char_length(btrim(reason)) between 1 and 200),
  created_at timestamptz not null,
  primary key(tenant_id,id),
  unique(tenant_id,order_id),
  foreign key(tenant_id,order_id) references orders(tenant_id,id),
  foreign key(tenant_id,outlet_id) references outlets(tenant_id,id),
  foreign key(tenant_id,shift_id) references shifts(tenant_id,id),
  foreign key(tenant_id,employee_id) references employees(tenant_id,id),
  foreign key(tenant_id,approved_by) references employees(tenant_id,id)
);
create index if not exists refunds_outlet_idx on refunds(tenant_id,outlet_id,created_at);
alter table refunds enable row level security;
do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='refunds' and policyname='iso'
  ) then
    create policy iso on refunds using (tenant_id = nullif(current_setting('app.tenant',true),'')::uuid);
  end if;
  if exists (select 1 from pg_roles where rolname = 'pos_app') then
    grant select, insert on refunds to pos_app;
  end if;
end $$;

alter table order_items add column if not exists voided_at timestamptz;

do $$ begin
  if exists (select 1 from pg_constraint where conname='orders_status_check' and conrelid='orders'::regclass) then
    alter table orders drop constraint orders_status_check;
  end if;
  if not exists (select 1 from pg_constraint where conname='orders_status_check' and conrelid='orders'::regclass) then
    alter table orders add constraint orders_status_check check(status in('open','paid','void','refunded'));
  end if;
end $$;

alter table tenants add column if not exists plan text not null default 'kasir';
alter table tenants add column if not exists subscription_until timestamptz;
update tenants set subscription_until = now() + interval '14 days' where subscription_until is null;
alter table tenants alter column subscription_until set default (now() + interval '14 days');
alter table tenants alter column subscription_until set not null;
