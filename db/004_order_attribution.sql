-- Tipe order, jejak persetujuan diskon, dan perangkat pembuat transaksi.
alter table orders add column if not exists order_type text not null default 'dine_in';
alter table orders add column if not exists discount_approved_by uuid;
alter table orders add column if not exists device_id uuid;
alter table shifts add column if not exists device_id uuid;
alter table payments add column if not exists device_id uuid;
alter table cash_movements add column if not exists device_id uuid;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'orders_order_type_check') then
    alter table orders add constraint orders_order_type_check check(order_type in('dine_in','takeaway'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_discount_approved_by_fkey') then
    alter table orders add constraint orders_discount_approved_by_fkey foreign key(tenant_id, discount_approved_by) references employees(tenant_id,id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_device_id_fkey') then
    alter table orders add constraint orders_device_id_fkey foreign key(device_id) references devices(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shifts_device_id_fkey') then
    alter table shifts add constraint shifts_device_id_fkey foreign key(device_id) references devices(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'payments_device_id_fkey') then
    alter table payments add constraint payments_device_id_fkey foreign key(device_id) references devices(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cash_movements_device_id_fkey') then
    alter table cash_movements add constraint cash_movements_device_id_fkey foreign key(device_id) references devices(id);
  end if;
end $$;
