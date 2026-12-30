-- 009: jejak audit owner untuk penyesuaian stok, perubahan harga produk/pilihan, dan perubahan pajak outlet.
create table if not exists audit_logs(
  id bigserial primary key,
  tenant_id uuid not null references tenants,
  actor_user_id uuid references users(id),
  actor_email text not null,
  action text not null check(action in('stock.adjust','product.price','modifier.price','outlet.tax')),
  entity text not null,
  entity_id uuid not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_tenant_created_idx on audit_logs(tenant_id, created_at desc);
alter table audit_logs enable row level security;
do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='audit_logs' and policyname='iso'
  ) then
    create policy iso on audit_logs using (tenant_id = nullif(current_setting('app.tenant', true), '')::uuid);
  end if;
  if exists (select 1 from pg_roles where rolname = 'pos_app') then
    grant select, insert on audit_logs to pos_app;
    grant usage, select on sequence audit_logs_id_seq to pos_app;
  end if;
end $$;
