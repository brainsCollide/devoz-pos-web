-- 011: hash payload operasi untuk idempotensi sync/push.
-- Baris lama boleh NULL dan akan diikat ke hash payload saat retry pertama.
alter table sync_ops add column if not exists payload_hash text;
