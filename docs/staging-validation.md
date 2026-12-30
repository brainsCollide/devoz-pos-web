# Laporan Validasi Staging DevOz POS — 30 Desember 2026

Validasi ini mencakup deployment staging (Preview Vercel), database staging terpisah (`devoz_staging`),
pengujian API end-to-end, backup/pemulihan, dan pemeriksaan dashboard owner.
Laporan JSON mesin: [`staging-validation-report.json`](./staging-validation-report.json) (hasil harness E2E)
dan [`staging-restore-verify.json`](./staging-restore-verify.json) (verifikasi hasil restore).

## 1. Ringkasan status

| # | Area | Status | Bukti singkat |
|---|------|--------|---------------|
| 1 | Staging environment & deployment | PASS (dengan catatan proteksi) | Deployment Preview `v0/staging-e2e-validation` READY; env Preview → `devoz_staging`, `AUTH_SECRET` terpisah; `vercel curl` mengembalikan 200 `/login` dan JSON API (401 tanpa token). Lihat §2.3 untuk batas akses otomatis. |
| 2 | Backup & restore | PASS | Backup 27 tabel / 1.692 baris (checksum `13aaf538…b5b2835`) dipulihkan ke `devoz_restore_test`; 0 selisih baris, hash isi 15 tabel kunci identik, 0 orphan FK, sequence lanjut. |
| 3 | Pembayaran, shift, refund, laporan | PASS (16/16 sub-skenario diterapkan; 41 skenario PASS) + 1 keterbatasan: refund parsial tidak didukung | Tunai wajib shift perangkat sendiri, QRIS, split, tolak lebih bayar, refund penuh (tunai wajib shift, non-tunai tanpa shift), tutup shift buta, Perlu Ditinjau, laporan harian/shift/penyesuaian, tanggal jual vs tanggal refund. |
| 4 | Sinkronisasi offline & dua perangkat | PASS (19/19) | Antrean offline batch, pull stok/master, state bersama A↔B, kirim ulang → `duplicate`, UUID sama payload beda → `konflik` (`retry:false`), bayar bersamaan, koneksi putus lalu retry — tidak ada data ganda. |
| 5 | Inventori & modifier | PASS (39/39) | Modifier valid/kunci grup/resep, modifier lintas produk ditolak, perubahan harga modifier & produk (harga lama ditolak, historis tetap), stok potong dari resep produk+modifier, void (kembali/buang), refund stok (kembali/buang), penyesuaian + audit, bahan di bawah minimum terdeteksi. |
| 6 | Backup otomatis (cron) di staging | TIDAK DIUJI DI STAGING | Vercel Cron hanya berjalan di Production; endpoint cron staging butuh `CRON_SECRET` (env sensitive, tidak dapat dibaca dari sandbox). Logika backup terenkripsi + auth endpoint sudah diuji otomatis oleh `npm test` (`test/backup.test.ts`). |
| 7 | Dashboard owner (login, halaman, data, empty/error, responsif) | PASS | Login owner, Ringkasan, Laporan (3 tab), Perlu Ditinjau, Inventori, mobile 390×844 (tanpa overflow horizontal, drawer menu) — direkam di video QA. |
| 8 | Laporan validasi | PASS | Dokumen ini + dua berkas JSON di atas. |

Satu skenario berstatus **NOT SUPPORTED** (bukan bug): **refund parsial**. Payload `order.refund` menerima `amount`,
tetapi server selalu mencatat refund sebesar total order (terverifikasi: permintaan refund 5.000 pada order 10.000
tercatat 10.000 dan order menjadi `refunded`). Tidak ada alur refund sebagian di API maupun UI.

## 2. Lingkungan staging

### 2.1 Database & konfigurasi
- Database staging: Neon branch/database **`devoz_staging`** (`ep-restless-river-bl4ryzoy…`), terpisah dari database produksi (`production`) pada project Neon yang sama.
- Environment **Preview** Vercel (diverifikasi dengan `vercel env pull --environment preview`):
  - `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PRISMA_URL` → `devoz_staging` (target `preview`; target `production`/`development` tetap ke database produksi).
  - `AUTH_SECRET` berbeda dari lokal/development sehingga token sesi staging tidak berlaku di produksi.
  - `BLOB_READ_WRITE_TOKEN`, `BACKUP_ENCRYPTION_KEY`, `CRON_SECRET` tersedia untuk Preview.
- Skema `devoz_staging` dimigrasikan dengan `node --env-file=<staging-unpooled> scripts/migrate.mjs` (idempoten, `grants.sql` diterapkan ulang).
- Catatan: variabel `PGHOST`, `PGPASSWORD`, `POSTGRES_USER`, dst. bawaan integrasi Neon masih menunjuk produksi; tidak ada kode aplikasi yang membacanya. Hanya `DATABASE_URL` yang dipakai koneksi aplikasi (`lib/db.ts`) dan sudah diarahkan ke staging.

### 2.2 Deployment staging
- Branch: `v0/staging-e2e-validation` (dari `main`).
- Deployment Preview READY (commit aplikasi `70c9d52`, isi aplikasi identik dengan `main`): `https://devoz-pos-77pkr44z4-brainscollides-projects.vercel.app` (URL Preview berganti tiap push; cari yang terbaru lewat `vercel ls`).
- Proteksi: Vercel Authentication (`all_except_custom_domains`) → seluruh URL preview dilindungi.

### 2.3 Cara akses & keterbatasan pengujian otomatis ke URL deployment
- Tanpa kredensial: `curl` ke deployment mendapat `302 Protected by Vercel Authentication` (sesuai harapan).
- Dengan CLI tim: `vercel curl /login --deployment <url> -- --silent --show-error` mengembalikan **200** (HTML halaman login) dan `vercel curl /api/v1/outlets --deployment <url> -- …` mengembalikan `{"error":"belum login"}` **401** — deployment melayani aplikasi dengan benar.
- **Batas:** sandbox ini tidak memiliki *Protection Bypass for Automation* yang berfungsi (project sudah punya entri `protectionBypass` lama tanpa env var; penambahan `VERCEL_AUTOMATION_BYPASS_SECRET` lalu direplikasi tidak mengaktifkan header `x-vercel-protection-bypass`, sehingga `vercel curl` pun tidak selalu melampirkan token bypass dari proses otomatis). Karena itu:
  - Harness E2E penuh (§3–§5) dijalankan terhadap **server Next lokal di port 3100 dengan environment Preview yang sama** (`DATABASE_URL` = `devoz_staging`, `AUTH_SECRET` staging, `node scripts/staging-e2e.mjs`), sehingga seluruh operasi tulis/baca benar-benar mengenai database `devoz_staging` dan diverifikasi silang langsung ke tabelnya (`E2E_DB_URL`).
  - Pemeriksaan dashboard owner (§6) memakai server lokal yang sama (database staging) lewat browser.
  - Pemeriksaan pada URL deployment terbatas pada uji akses di atas.
- Untuk mengaktifkan uji otomatis langsung ke URL Preview: aktifkan **Settings → Deployment Protection → Protection Bypass for Automation** di dashboard Vercel, lalu jalankan
  `STAGING_URL=https://<url-preview> VERCEL_BYPASS_SECRET=<secret> E2E_DB_URL=<koneksi langsung devoz_staging> node scripts/staging-e2e.mjs --report out.json`.
  Harness sudah mendukung header `x-vercel-protection-bypass` (`VERCEL_BYPASS_SECRET`).

## 3. Hasil harness E2E (database staging)

Perintah: `STAGING_URL=http://localhost:3100 E2E_DB_URL=<unpooled devoz_staging> node scripts/staging-e2e.mjs --report …`
Run `mya68acv479a`, tenant uji `Staging E2E mya68acv479a`, tanggal WIB `2026-12-30`, skenario lintas hari 20→21 Des 2026.

**Total: 114 PASS · 0 FAIL · 1 NOT SUPPORTED · 0 BLOCKED** (detail per kasus ada di `staging-validation-report.json`).

| Suite | PASS | Isi |
|-------|------|-----|
| setup | 9 | registrasi owner, outlet (service 0%, pajak 0%, round 100), langganan aktif, kasir & owner, 2 perangkat, bahan+stok awal, resep, grup/modifier+resep modifier, tautan produk–grup |
| inventory | 39 | modifier valid & snapshot, tolak modifier lintas produk/grup wajib, ubah harga modifier/produk (klien harga lama ditolak, historis tetap), flag `harga_beda`, void (`return`/`discard`, persetujuan owner), refund stok (`return`/`discard`), aturan refund, penyesuaian stok + validasi, low-stock |
| payments | 41 | tunai wajib `shiftId` perangkat sendiri, QRIS, split & overpay, kas masuk/keluar, pembayaran tertahan (order lunas/void/shift tertutup), tutup shift & selisih, laporan harian/metode/refund, laporan shift, laporan penyesuaian, lintas tanggal jual vs refund, transaksi terbaru |
| sync | 19 | online, antrean offline batch, state bersama A↔B, pull stok/master (tanpa PIN plaintext), dua perangkat bayar bersamaan, op id sama bersamaan (1 applied + 1 duplicate), koneksi putus lalu retry, replay batch → duplicate, UUID sama payload beda → konflik, stok akhir & laporan setelah sinkronisasi, rekap shift S2 |
| audit | 6 | `stock.adjust`, `modifier.price`, `product.price`, `outlet.tax` tercatat dengan pelaku owner & detail from/to |
| unsupported | 1 | refund parsial (NOT SUPPORTED) |

Angka kunci yang diverifikasi (run final):

- **Pembayaran**: tunai tanpa `shiftId` → `pembayaran tunai wajib memakai shiftId`; tunai dengan shift perangkat lain → `shift bukan milik perangkat ini`; lebih bayar → `nominal melebihi sisa tagihan`; split tunai 10.000 + QRIS 15.000 melunasi order 25.000.
- **Refund**: refund kedua ditolak (`hanya order lunas yang bisa direfund`); refund tunai tanpa shift → `refund tunai wajib memakai shiftId`; refund dengan shift tertutup → `shift sudah ditutup`; item asli tidak di-void; stok kembali hanya bila `stock:'return'`.
- **Shift**: shift S1 (modal 100.000, 09:00–18:00) — tunai 90.000, non-tunai 45.000, kas masuk 50.000, kas keluar 20.000, refund tunai 50.000, kas seharusnya **170.000**, kas fisik 169.500, selisih **−500**; shift S2 (modal 50.000) — tunai 40.000, non-tunai 30.000, kas seharusnya/fisik 90.000, selisih 0.
- **Laporan harian 30 Des**: omzet kotor **205.000** (15 transaksi, 16 item), refund **70.000** (4 refund), total bersih **135.000**; metode tunai 130.000, QRIS 75.000 (pembayaran tertinjau tidak dihitung).
- **Lintas tanggal**: order 10.000 lunas 20 Des → laporan 20 Des kotor 10.000, refund 0, total 10.000; direfund 21 Des → laporan 21 Des kotor 0, refund 10.000, total −10.000; rekap shift lintas hari: tunai 10.000, refund tunai 10.000, kas seharusnya 50.000, fisik 50.000, selisih 0.
- **Penyesuaian 30 Des**: void 2 item Rp78.000, diskon 0, refund 3 order Rp60.000 (sebelum order lintas hari).
- **Perlu Ditinjau**: pembayaran tertahan (order sudah dibayar lunas ×2, order sudah dibatalkan, shift sudah ditutup) + 1 order bertanda `harga_beda`.
- **Stok akhir** (konsisten di API, `sync/pull`, dan halaman Inventori): Biji kopi 99.766 g, Susu 48.100 ml, Matcha 0 g (min 100 → Habis).

### 3.1 Skenario sinkronisasi offline — rincian

| Kasus | Hasil |
|-------|-------|
| Order + pembayaran online perangkat A | `applied` |
| Antrean offline (order + bayar) satu batch | `applied`, `applied` (berurutan) |
| Order dibuat perangkat A, dibayar perangkat B | `applied` (state bersama) |
| `sync/pull` perangkat B | stok = hasil penjualan A; harga modifier 6.000; resep 3 baris; productGroups 5; `pin_hash` tanpa PIN plaintext |
| Dua perangkat bayar order sama bersamaan | 1 pembayaran berlaku (10.000); upaya kedua dicatat `review_reason` "order sudah dibayar lunas" (masuk Perlu Ditinjau, tidak dihitung ganda) |
| Operasi `id` sama dikirim bersamaan | 1 `applied` + 1 `duplicate`; 1 baris pembayaran; `sync_ops.payload_hash` 64 hex |
| Koneksi putus (abort 15 ms) lalu kirim ulang | retry `applied`/`duplicate`; 1 pembayaran; order `paid` |
| Batch sukses dikirim ulang | semua `duplicate` |
| `id` sama, payload beda | `ok:false`, `retry:false`, "konflik: op id sudah dipakai untuk payload yang berbeda"; total order tidak berubah |

## 4. Backup & restore database staging

1. **Backup manual** `devoz_staging` (30 Des 2026 13:17:09 UTC):
   `node --env-file=<staging-unpooled> scripts/backup.mjs --out backups/staging-20261230T131709Z.json`
   → `backup ok: 27 tabel, 1692 baris`, checksum konten `13aaf5387d70c8286224e45d228278892334fdadd0588837e07c93b14b5b2835`,
   sha256 berkas `8faa4160…043e7b`, izin berkas 600 (`backups/` diabaikan git; tidak di-commit karena memuat hash password/PIN & token perangkat).
2. **Restore ke database kosong** `devoz_restore_test` (dibuat di Neon branch staging):
   `node --env-file=<restore.env> scripts/restore.mjs backups/staging-20261230T131709Z.json`
   → `restore ok: 27 tabel, 1692 baris` (checksum diverifikasi sebelum impor; migrasi dijalankan lebih dulu).
3. **Verifikasi** (`docs/staging-restore-verify.json`):
   - Jumlah baris 27 tabel: **0 selisih** (total 1.692 baris di kedua database).
   - Hash isi penuh 15 tabel kunci (`tenants`, `users`, `outlets`, `employees`, `devices`, `products`, `orders`, `order_items`, `payments`, `refunds`, `shifts`, `stock_movements`, `audit_logs`, `modifiers`, `recipes`): **identik**.
   - Integritas FK: `payments→orders`, `order_items→orders`, `orders→outlets`, `refunds→orders` = **0 orphan**.
   - Sequence: `audit_logs` max 49 / last_value 49; `stock_movements` max 353 / last_value 353 (`is_called=true`).
4. **Guard**: restore kedua ke target yang sama tanpa `--force` ditolak: `database tujuan tidak kosong (tabel audit_logs berisi data)`.
5. Database `devoz_restore_test` dibiarkan ada di branch staging sebagai bukti audit; boleh di-drop kapan saja.
6. **Backup otomatis (cron)** tidak dijalankan di staging: Vercel Cron hanya aktif di Production dan `CRON_SECRET` Preview bersifat sensitive (tidak bisa dibaca sandbox). Jalur enkripsi AES-256-GCM, auth endpoint (`503` tanpa secret, `401` token salah), upload Blob, dan pemulihan berkas `.json.enc` sudah dicakup `npm test`.

## 5. Temuan & catatan

1. **Refund parsial tidak didukung** — `order.refund` selalu refund penuh sebesar `orders.total`; field `amount` dari klien diabaikan (bukan bug, tetapi perlu keputusan produk bila refund sebagian diinginkan).
2. **Audit log belum punya halaman dashboard** — entri `audit_logs` tercatat benar (`stock.adjust`, `product.price`, `modifier.price`, `outlet.tax`), tetapi menu navigasi owner belum memuat halaman audit; saat ini hanya dapat dibaca lewat database/API internal. Status: celah UI, bukan kegagalan pencatatan.
3. **Proteksi Preview menghalangi uji otomatis langsung** — lihat §2.3; aktifkan Protection Bypass for Automation bila ingin menjalankan harness ke URL Preview.
4. **`POSTGRES_*`/`PG*` bawaan integrasi masih produksi** — tidak dipakai kode aplikasi, tetapi sebaiknya dirapikan agar tim tidak salah memakai (mis. `psql $POSTGRES_URL` akan mengenai produksi).
5. **Pembayaran bersamaan untuk order yang sama** menghasilkan satu pembayaran efektif dan kelebihannya tercatat sebagai pembayaran tertinjau (`order sudah dibayar lunas`) — bukan data ganda dan tidak dihitung di laporan; owner dapat menindaklanjuti di Perlu Ditinjau.
6. Transaksi uji meninggalkan beberapa tenant `Staging E2E …`/`Smoke …` di `devoz_staging` (hanya database staging).

## 6. Pemeriksaan dashboard owner

Dilakukan di browser (Chromium, `agent-browser`) terhadap server staging lokal (DATABASE `devoz_staging`) dengan akun owner hasil uji E2E, viewport desktop 1280×800 dan mobile 390×844. Rekaman: video QA `staging-dashboard-edited.mp4` (lampiran chat).

| Halaman/status | Hasil |
|----------------|-------|
| `/login` | form email/password tampil; login owner → redirect `/` (cookie sesi) |
| Ringkasan `/` | Total Penjualan Rp135.000, 15 transaksi, rata-rata Rp13.667, 16 pcs; grafik per jam; kartu Stok Menipis (Matcha); Transaksi Terbaru (metode & status); badge notifikasi 6 (1 stok menipis + 5 perlu ditinjau) |
| Laporan → Penjualan Harian | Total 135.000 (15 transaksi, refund 70.000), kotor 205.000, refund tanggal ini −70.000, bersih 135.000, produk terlaris (Teh 13 pcs, Kopi 3 pcs) |
| Laporan → Rekap Shift | 2 shift ditutup; S1 modal 100.000, penjualan 135.000 (tunai 90.000, refund −50.000), kas in/out 50.000/20.000, seharusnya 170.000, fisik 169.500, selisih −500; S2 sesuai 90.000/90.000; mutasi kas tercatat |
| Laporan → Void, Diskon & Refund | item void Rp78.000 (2), diskon Rp0, refund Rp70.000 (4 order), total penyesuaian Rp148.000 |
| Perlu Ditinjau | 4 pembayaran ditinjau (Rp30.000, tidak masuk laporan) + 1 order bertanda (harga beda Rp9.000) dengan alasan jelas |
| Inventori Bahan | 3 bahan aktif, 1 menipis, 1 habis; stok Biji kopi 99.766 g, Matcha 0 g (Habis), Susu 48.100 ml |
| Mobile 390×844 | kartu 2 kolom, tabel dapat digulir di dalam kartu (tanpa overflow horizontal: `scrollWidth = innerWidth = 390`), drawer menu lengkap |
| Empty/error state | Empty state terverifikasi (tab Diskon menampilkan “Tidak ada order berdiskon pada rentang tanggal ini.”), validasi form login & rate-limit ada di kode + unit test; error boundary (`app/(dashboard)/error.tsx`) dan state loading tersedia — tidak dipicu runtime pada validasi ini karena data staging tidak menghasilkan error server |

## 7. Menjalankan ulang

```bash
# 1) Siapkan env staging lokal (nilai Preview → .env.staging) lalu migrasi
node --env-file=.env.staging scripts/migrate.mjs

# 2) Jalankan server lokal dengan env staging (contoh: DATABASE_URL=… AUTH_SECRET=… next dev -p 3100)
# 3) Harness E2E penuh (membuat tenant uji baru, aman untuk data lain)
STAGING_URL=http://localhost:3100 E2E_DB_URL="<koneksi langsung devoz_staging>" \
  node scripts/staging-e2e.mjs --report /tmp/v0-workspace/e2e.json

# Jika Protection Bypass for Automation diaktifkan di Vercel:
STAGING_URL=https://<url-preview>.vercel.app VERCEL_BYPASS_SECRET=<secret> E2E_DB_URL="<unpooled devoz_staging>" \
  node scripts/staging-e2e.mjs --report /tmp/v0-workspace/e2e.json

# Backup & restore
node --env-file=.env.staging scripts/backup.mjs --out backups/staging-$(date -u +%Y%m%dT%H%M%SZ).json
RESTORE_DATABASE_URL="postgres://…/devoz_restore_test" node scripts/restore.mjs backups/staging-….json
```
