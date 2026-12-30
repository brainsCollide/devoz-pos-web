-- 008: daftar "Perlu ditinjau", pelaku penambahan item, satu shift terbuka per perangkat, dan index transaksi.
-- Pembayaran yang sudah diterima tetapi tidak bisa diterapkan normal (order lunas/batal/refund atau shift tutup)
-- tetap disimpan di payments dengan review_reason terisi; order yang harga/variannya menyimpang ditandai di review_flags.
alter table orders add column if not exists review_flags jsonb not null default '[]'::jsonb;
alter table payments add column if not exists review_reason text;
alter table order_items add column if not exists added_by uuid;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'order_items_added_by_fkey' and conrelid = 'order_items'::regclass) then
    alter table order_items add constraint order_items_added_by_fkey foreign key(tenant_id, added_by) references employees(tenant_id,id);
  end if;
end $$;

create index if not exists order_items_order_idx on order_items(tenant_id, order_id);
create index if not exists payments_order_idx on payments(tenant_id, order_id);
create index if not exists payments_shift_idx on payments(tenant_id, shift_id);
create index if not exists stock_movements_ingredient_idx on stock_movements(tenant_id, ingredient_id);
create index if not exists stock_movements_order_item_idx on stock_movements(tenant_id, order_item_id);
create index if not exists orders_outlet_created_idx on orders(tenant_id, outlet_id, created_at);
-- Satu perangkat hanya boleh punya satu shift terbuka.
create unique index if not exists shifts_open_device_uidx on shifts(tenant_id, device_id) where closed_at is null;
