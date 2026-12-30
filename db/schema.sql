create table tenants(id uuid primary key default gen_random_uuid(), name text not null,
  plan text not null default 'kasir',
  subscription_until timestamptz not null default (now() + interval '14 days'));
create table users(id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants, email text not null unique, password_hash text not null);
create table outlets(tenant_id uuid not null references tenants, id uuid default gen_random_uuid(), name text not null,
  service_bp int not null default 0 check(service_bp between 0 and 10000), tax_bp int not null default 0 check(tax_bp between 0 and 1000),
  tax_inclusive boolean not null default false, round_to int not null default 1 check(round_to>0), receipt_footer text not null default '', primary key(tenant_id,id));
create table devices(id uuid primary key default gen_random_uuid(), tenant_id uuid not null, outlet_id uuid not null, name text not null, active boolean not null default true,
  foreign key(tenant_id,outlet_id) references outlets(tenant_id,id));
create table employees(tenant_id uuid not null references tenants, id uuid default gen_random_uuid(), name text not null, role text not null check(role in('owner','kasir','pelayan')), pin_hash text not null, active boolean not null default true, primary key(tenant_id,id));
create table categories(tenant_id uuid not null references tenants, id uuid default gen_random_uuid(), name text not null, active boolean not null default true, primary key(tenant_id,id));
create table products(tenant_id uuid not null, id uuid default gen_random_uuid(), category_id uuid, name text not null, sku text, price int not null check(price>=0), image_url text, active boolean not null default true,
  primary key(tenant_id,id), unique(tenant_id,sku), foreign key(tenant_id,category_id) references categories(tenant_id,id));
create table dining_tables(tenant_id uuid not null, id uuid default gen_random_uuid(), outlet_id uuid not null, area text not null default '', name text not null, active boolean not null default true,
  primary key(tenant_id,id), foreign key(tenant_id,outlet_id) references outlets(tenant_id,id));
create table ingredients(tenant_id uuid not null references tenants, id uuid default gen_random_uuid(), name text not null, unit text not null, min_qty int not null default 0, active boolean not null default true, primary key(tenant_id,id));
create table recipes(tenant_id uuid not null, product_id uuid not null, ingredient_id uuid not null, qty int not null check(qty>0), primary key(tenant_id,product_id,ingredient_id),
  foreign key(tenant_id,product_id) references products(tenant_id,id), foreign key(tenant_id,ingredient_id) references ingredients(tenant_id,id));
-- varian = grup min 1 max 1; tambahan = min 0 max N
create table modifier_groups(tenant_id uuid not null references tenants, id uuid default gen_random_uuid(), name text not null, min_select int not null default 0 check(min_select>=0), max_select int not null default 1 check(max_select>=1), active boolean not null default true, check(min_select<=max_select), primary key(tenant_id,id));
create table modifiers(tenant_id uuid not null, id uuid default gen_random_uuid(), group_id uuid not null, name text not null, price int not null default 0 check(price>=0), active boolean not null default true, primary key(tenant_id,id), foreign key(tenant_id,group_id) references modifier_groups(tenant_id,id));
create table product_groups(tenant_id uuid not null, product_id uuid not null, group_id uuid not null, primary key(tenant_id,product_id,group_id), foreign key(tenant_id,product_id) references products(tenant_id,id), foreign key(tenant_id,group_id) references modifier_groups(tenant_id,id));
-- qty boleh negatif, mis. "tanpa gula" mengurangi pemakaian resep dasar
create table modifier_recipes(tenant_id uuid not null, modifier_id uuid not null, ingredient_id uuid not null, qty int not null check(qty<>0), primary key(tenant_id,modifier_id,ingredient_id), foreign key(tenant_id,modifier_id) references modifiers(tenant_id,id), foreign key(tenant_id,ingredient_id) references ingredients(tenant_id,id));
create table shifts(tenant_id uuid not null, id uuid not null, outlet_id uuid not null, device_id uuid constraint shifts_device_id_fkey references devices(id), opened_by uuid not null, opening_cash int not null check(opening_cash>=0), opened_at timestamptz not null, closed_at timestamptz, counted_cash int, closed_by uuid,
  primary key(tenant_id,id), foreign key(tenant_id,outlet_id) references outlets(tenant_id,id), foreign key(tenant_id,opened_by) references employees(tenant_id,id),
  constraint shifts_closed_by_fkey foreign key(tenant_id,closed_by) references employees(tenant_id,id));
create table cash_movements(tenant_id uuid not null, id uuid not null, shift_id uuid not null, device_id uuid constraint cash_movements_device_id_fkey references devices(id), employee_id uuid, type text not null check(type in('in','out')), amount int not null check(amount>0),
  reason text not null check(char_length(btrim(reason)) between 1 and 200), created_at timestamptz not null,
  primary key(tenant_id,id), foreign key(tenant_id,shift_id) references shifts(tenant_id,id),
  constraint cash_movements_employee_id_fkey foreign key(tenant_id,employee_id) references employees(tenant_id,id));
create index cash_movements_shift_idx on cash_movements(tenant_id,shift_id);
create table orders(tenant_id uuid not null, id uuid not null, outlet_id uuid not null, device_id uuid constraint orders_device_id_fkey references devices(id), table_id uuid, employee_id uuid not null, receipt_no text not null,
  order_type text not null default 'dine_in' constraint orders_order_type_check check(order_type in('dine_in','takeaway')),
  service_bp int not null, tax_bp int not null, tax_inclusive boolean not null, round_to int not null check(round_to>0), discount int not null default 0 check(discount>=0),
  discount_approved_by uuid,
  total int not null default 0, status text not null default 'open' check(status in('open','paid','void','refunded')), review_flags jsonb not null default '[]'::jsonb, created_at timestamptz not null,
  primary key(tenant_id,id), unique(tenant_id,outlet_id,receipt_no), foreign key(tenant_id,outlet_id) references outlets(tenant_id,id),
  foreign key(tenant_id,table_id) references dining_tables(tenant_id,id), foreign key(tenant_id,employee_id) references employees(tenant_id,id),
  constraint orders_discount_approved_by_fkey foreign key(tenant_id,discount_approved_by) references employees(tenant_id,id));
create table order_items(tenant_id uuid not null, id uuid not null, order_id uuid not null, product_id uuid not null, name text not null, price int not null check(price>=0), qty int not null check(qty>0), note text not null default '',
  added_by uuid, voided_by uuid, void_reason text, voided_at timestamptz, primary key(tenant_id,id), foreign key(tenant_id,order_id) references orders(tenant_id,id), foreign key(tenant_id,product_id) references products(tenant_id,id),
  constraint order_items_added_by_fkey foreign key(tenant_id,added_by) references employees(tenant_id,id), foreign key(tenant_id,voided_by) references employees(tenant_id,id));
create table order_item_modifiers(tenant_id uuid not null, order_item_id uuid not null, modifier_id uuid not null, name text not null, price int not null check(price>=0), primary key(tenant_id,order_item_id,modifier_id), foreign key(tenant_id,order_item_id) references order_items(tenant_id,id), foreign key(tenant_id,modifier_id) references modifiers(tenant_id,id));
create table payments(tenant_id uuid not null, id uuid not null, order_id uuid not null, shift_id uuid, device_id uuid constraint payments_device_id_fkey references devices(id), employee_id uuid, method text not null check(method in('cash','qris','transfer')), amount int not null check(amount>0), paid_at timestamptz not null, review_reason text,
  primary key(tenant_id,id), foreign key(tenant_id,order_id) references orders(tenant_id,id), foreign key(tenant_id,shift_id) references shifts(tenant_id,id),
  constraint payments_employee_id_fkey foreign key(tenant_id,employee_id) references employees(tenant_id,id));
-- Pengembalian dana order lunas; satu order hanya bisa direfund sekali.
create table refunds(tenant_id uuid not null, id uuid not null, order_id uuid not null, outlet_id uuid not null, shift_id uuid, device_id uuid constraint refunds_device_id_fkey references devices(id),
  employee_id uuid not null, approved_by uuid not null, method text not null check(method in('cash','qris','transfer')), amount int not null check(amount>0),
  stock text not null default 'discard' check(stock in('return','discard')), reason text not null check(char_length(btrim(reason)) between 1 and 200), created_at timestamptz not null,
  primary key(tenant_id,id), unique(tenant_id,order_id), constraint refunds_cash_shift_check check(method <> 'cash' or shift_id is not null), foreign key(tenant_id,order_id) references orders(tenant_id,id), foreign key(tenant_id,outlet_id) references outlets(tenant_id,id),
  foreign key(tenant_id,shift_id) references shifts(tenant_id,id), foreign key(tenant_id,employee_id) references employees(tenant_id,id), foreign key(tenant_id,approved_by) references employees(tenant_id,id));
create index refunds_outlet_idx on refunds(tenant_id,outlet_id,created_at);
-- Jejak audit owner: siapa menyesuaikan stok, mengubah harga produk/pilihan, dan mengubah pajak outlet.
create table audit_logs(id bigserial primary key, tenant_id uuid not null references tenants, actor_user_id uuid references users(id),
  actor_email text not null, action text not null check(action in('stock.adjust','product.price','modifier.price','outlet.tax')),
  entity text not null, entity_id uuid not null, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());
create index audit_logs_tenant_created_idx on audit_logs(tenant_id, created_at desc);
-- Batas percobaan pendaftaran akun owner per alamat IP.
create table register_attempts(ip text primary key, count int not null default 1, window_start timestamptz not null default now());
create table stock_movements(id bigserial primary key, tenant_id uuid not null, ingredient_id uuid not null, qty int not null, reason text not null, order_item_id uuid, created_at timestamptz not null default now(),
  foreign key(tenant_id,ingredient_id) references ingredients(tenant_id,id));
create table sync_ops(tenant_id uuid not null, op_id uuid not null, payload_hash text, created_at timestamptz not null default now(), primary key(tenant_id,op_id));
create index order_items_order_idx on order_items(tenant_id,order_id);
create index payments_order_idx on payments(tenant_id,order_id);
create index payments_shift_idx on payments(tenant_id,shift_id);
create index stock_movements_ingredient_idx on stock_movements(tenant_id,ingredient_id);
create index stock_movements_order_item_idx on stock_movements(tenant_id,order_item_id);
create index orders_outlet_created_idx on orders(tenant_id,outlet_id,created_at);
-- Satu perangkat hanya boleh punya satu shift terbuka.
create unique index shifts_open_device_uidx on shifts(tenant_id,device_id) where closed_at is null;

do $$ declare t text; begin
  foreach t in array array['outlets','employees','categories','products','dining_tables','ingredients','recipes','shifts','cash_movements','orders','order_items','payments','stock_movements','sync_ops','modifier_groups','modifiers','product_groups','modifier_recipes','order_item_modifiers','refunds','audit_logs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy iso on %I using (tenant_id = nullif(current_setting(''app.tenant'',true),'''')::uuid)', t);
  end loop;
end $$;
