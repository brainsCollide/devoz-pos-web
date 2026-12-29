-- Karyawan pembuat/pelaku transaksi: penutup shift, penerima pembayaran, dan pembuat mutasi kas.
alter table shifts add column if not exists closed_by uuid;
alter table payments add column if not exists employee_id uuid;
alter table cash_movements add column if not exists employee_id uuid;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shifts_closed_by_fkey') then
    alter table shifts add constraint shifts_closed_by_fkey foreign key(tenant_id, closed_by) references employees(tenant_id,id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'payments_employee_id_fkey') then
    alter table payments add constraint payments_employee_id_fkey foreign key(tenant_id, employee_id) references employees(tenant_id,id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cash_movements_employee_id_fkey') then
    alter table cash_movements add constraint cash_movements_employee_id_fkey foreign key(tenant_id, employee_id) references employees(tenant_id,id);
  end if;
end $$;
