-- Refund tunai wajib terkait shift.
-- NOT VALID menjaga data lama yang mungkin belum punya shift_id tetap aman, tetapi baris baru wajib mematuhinya.
do $$ begin
  if not exists (
    select 1 from pg_constraint where conname = 'refunds_cash_shift_check' and conrelid = 'refunds'::regclass
  ) then
    alter table refunds add constraint refunds_cash_shift_check check(method <> 'cash' or shift_id is not null) not valid;
  end if;
end $$;
