# pos-web (backend)

## Jalankan
1. `npm install`, salin `.env.example` ke `.env`, isi nilainya.
2. Buat database `pos` di psql sebagai admin.
3. `node --env-file=.env scripts/migrate.mjs` — membuat role `pos_app` (tanpa login, tanpa bypass RLS) bila belum ada, menjalankan `db/schema.sql` hanya bila database masih kosong, lalu menjalankan migrasi bernomor (`db/002_security.sql` dst.) yang belum tercatat di tabel `schema_migrations`, dan selalu menerapkan ulang `db/grants.sql`. Aman dijalankan ulang: database lama di-upgrade tanpa menghapus data.
4. `npm run dev` · tes: `npm test`

## Staging
Staging memakai deployment Preview Vercel dengan database terpisah dari produksi.
1. Database staging: Neon branch/database **`devoz_staging`** (produksi memakai database terpisah `production` di project Neon yang sama). Jangan arahkan staging ke database produksi.
2. Environment **Preview** di Vercel (Project → Settings → Environment Variables) — sudah dikonfigurasi:
   - `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PRISMA_URL` → `devoz_staging` (target Preview saja; target Production/Development tetap ke database produksi). Aplikasi hanya membaca `DATABASE_URL`.
   - `AUTH_SECRET` terpisah dari produksi (sesi owner staging tidak bisa dipakai di produksi dan sebaliknya).
   - `BLOB_READ_WRITE_TOKEN`, `BACKUP_ENCRYPTION_KEY` acak, `CRON_SECRET` acak; nilai bisa dibuat dengan `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
   - Catatan: `PGHOST`/`PGPASSWORD`/`POSTGRES_USER` dsb. bawaan integrasi Neon masih menunjuk produksi; tidak ada kode aplikasi yang membacanya (kecuali `POSTGRES_URL_NON_POOLING` di atas yang sudah diarahkan ke staging).
   Untuk lokal, salin `.env.example` ke `.env.staging` dan isi koneksi `devoz_staging`.
3. Jalankan migrasi ke database staging: `node --env-file=.env.staging scripts/migrate.mjs` (atau `DATABASE_URL=... node scripts/migrate.mjs`).
4. Hubungkan CLI sekali (`vercel link --yes --project devoz-pos-web`), lalu deploy: `npm run deploy:staging` (menjalankan `vercel deploy --yes --environment preview`). Mendorong branch ke GitHub juga otomatis membuat deployment Preview. CLI mencetak URL staging (`https://devoz-pos-<hash>-brainscollides-projects.vercel.app`, berubah tiap deployment).
5. Deployment Preview dilindungi Vercel Authentication. Untuk mengaksesnya dari CLI gunakan `vercel curl /login --deployment <url-staging> -- --silent --show-error`, atau buka lewat dashboard Vercel. Uji asap manual: buka `/login`, masuk sebagai owner, cek Ringkasan/Produk/Laporan/Perlu Ditinjau.
6. Validasi E2E lengkap: harness `scripts/staging-e2e.mjs` membuat tenant uji baru (tidak menyentuh tenant lain), menguji pembayaran/shift/refund/laporan, sinkronisasi offline dua perangkat, inventori & modifier, audit log, lalu menulis laporan JSON. Deployment Preview yang dilindungi tidak bisa dipanggil langsung dari CI tanpa Protection Bypass for Automation (aktifkan di Dashboard → Settings → Deployment Protection bila ingin `STAGING_URL=https://<url-preview> VERCEL_BYPASS_SECRET=<secret>`). Tanpa itu, jalankan harness terhadap server lokal yang memakai env Preview: salin nilai Preview ke `.env.staging`, lalu `STAGING_URL=http://localhost:3100 E2E_DB_URL=<koneksi langsung devoz_staging> node scripts/staging-e2e.mjs --report <berkas.json>`. Hasil validasi terakhir: `docs/staging-validation.md`.
7. Setelah lolos, merge ke `main` untuk deploy produksi.

Catatan: Vercel Cron hanya berjalan pada deployment Production. Di staging, endpoint backup diuji manual (lihat bagian berikut).

## Backup & pemulihan database
Backup menyimpan **data** seluruh tabel `public` dalam JSON + checksum SHA-256; skema tidak ikut disimpan karena pemulihan menjalankan migrasi lokal lebih dulu. Pulihkan dengan kode yang migrasinya sama dengan saat backup dibuat. Backup memuat hash password/PIN dan token perangkat, jadi simpan privat dan jangan commit (`backups/` sudah diabaikan git).

### Otomatis (Vercel Cron)
- `vercel.json` menjadwalkan `GET /api/cron/backup` setiap hari pukul 01.00 WIB (`0 18 * * *` UTC).
- Endpoint mewajibkan header `Authorization: Bearer <CRON_SECRET>` (Vercel mengirimnya otomatis bila env `CRON_SECRET` diatur). Tanpa `CRON_SECRET` endpoint mengembalikan 503; token salah 401.
- Sebelum diunggah, backup dienkripsi AES-256-GCM memakai `BACKUP_ENCRYPTION_KEY` lalu disimpan di Vercel Blob sebagai `backups/devoz-pos-<UTC>.json.enc`. Store Blob proyek ini bersifat public, jadi berkas di Blob hanya berisi ciphertext; tanpa kunci isinya tidak bisa dibaca. Simpan `BACKUP_ENCRYPTION_KEY` juga di password manager — bila hilang, backup otomatis tidak bisa dipulihkan.
- Env yang dibutuhkan: `CRON_SECRET`, `BACKUP_ENCRYPTION_KEY`, `DATABASE_URL` (atau `DATABASE_URL_UNPOOLED`/`BACKUP_DATABASE_URL`, diutamakan koneksi langsung), `BLOB_READ_WRITE_TOKEN`.
- Cron baru aktif setelah deployment Production berisi konfigurasi ini. Menguji manual di staging: `vercel curl /api/cron/backup --deployment <url-staging> -- --header "Authorization: Bearer $CRON_SECRET"` → respons `{ok:true, pathname, tables, rows, bytes}`.
- Unduh berkas `.json.enc` dari Vercel Dashboard → Storage → Blob untuk arsip di luar Vercel atau untuk dipulihkan.

### Manual
`node --env-file=.env scripts/backup.mjs --out backups/devoz-pos-manual.json` (atau `npm run db:backup -- --out ...`; tanpa `--out` menulis ke `backups/devoz-pos-<UTC>.json` dengan izin 600). Koneksi diambil dari `BACKUP_DATABASE_URL`, lalu `DATABASE_URL_UNPOOLED`, `POSTGRES_URL_NON_POOLING`, `DATABASE_URL`.

### Uji pulihkan backup
`npm test` menjalankan `test/backup.test.ts` (atau `npm run test:backup`): dump lalu restore ke database kosong, membandingkan seluruh tabel dan checksum, memastikan foreign key serta sequence (`audit_logs`, `stock_movements`) melanjutkan id terakhir, menolak target berisi data tanpa `--force`, menolak checksum palsu, memastikan berkas otomatis terenkripsi (tanpa data sensitif terbaca) dan gagal didekripsi dengan kunci salah, serta menguji auth endpoint cron dan path unggahan.

Langkah manual ke database pemulihan/staging:
1. Siapkan database kosong (boleh sudah dimigrasi selama belum ada data). Jangan gunakan database produksi sebagai target.
2. Untuk berkas terenkripsi (`.json.enc`), set `BACKUP_ENCRYPTION_KEY` yang sama dengan saat backup dibuat. Script restore mendeteksi berkas terenkripsi lalu mendekripsinya otomatis.
3. `RESTORE_DATABASE_URL="postgres://..." BACKUP_ENCRYPTION_KEY="..." node scripts/restore.mjs backups/devoz-pos-<UTC>.json.enc` (atau `npm run db:restore -- backups/devoz-pos-<UTC>.json` untuk backup manual). Script memverifikasi checksum, menjalankan migrasi, mengosongkan tabel, mengimpor data sesuai urutan foreign key, lalu menyetel ulang sequence.
4. Target yang berisi data ditolak; pakai `--force` hanya bila yakin ingin menimpanya.
5. Verifikasi hasil: login owner di dashboard, cek Ringkasan/Produk/Laporan, lalu `npm run db:migrate` untuk memastikan tidak ada migrasi tertunda.

## Endpoint (/api/v1, header `Authorization: Bearer <token>`)
- POST auth/register {email,password,business} · auth/login · auth/change-password {currentPassword,newPassword} · auth/logout-all
  Register dibatasi 5 percobaan per IP per 15 menit (IP dari header `x-forwarded-for`/`x-real-ip`; percobaan gagal tetap dihitung).
  Ganti password memverifikasi password lama lalu menaikkan `token_version`: semua sesi lama dicabut dan respons berisi token
  baru agar sesi yang sedang dipakai tetap masuk. `logout-all` mencabut semua sesi owner.
- GET/POST categories, products, tables, ingredients, employees, modifier-groups, modifiers · PUT/DELETE {resource}/:id (DELETE = nonaktifkan)
- PUT products/:id/recipe {items:[{ingredient_id,qty}]} · POST ingredients/:id/adjust {qty,reason}
- modifier-groups: {name, min_select, max_select} (varian = 1..1, tambahan = 0..N) · modifiers: {group_id, name, price}
- PUT products/:id/groups {group_ids} (mengganti seluruh grup produk) · GET products/:id/groups · GET product-groups (semua tautan tenant)
- GET outlets · PUT outlets/:id (service_bp/tax_bp: 1000 = 10%)
- GET/POST devices {outlet_id,name} · DELETE devices/:id
- GET reports/daily?date=YYYY-MM-DD[&outlet_id=] → {date, summary, hours, methods, top_products, refunds}
  · reports/shifts?from=YYYY-MM-DD&to=YYYY-MM-DD[&outlet_id=] → {from, to, shifts, cash_movements, totals}
  · reports/adjustments?from=YYYY-MM-DD&to=YYYY-MM-DD[&outlet_id=] → {from, to, voids, discounts, refunds, totals}
  Hanya owner (token perangkat 403). Penjualan harian = order yang pernah lunas (`paid` atau `refunded`) menurut
  pembayaran terakhir (WIB): omzet tetap dihitung pada tanggal penjualan (`summary.gross_total`), lalu refund dikurangkan
  pada tanggal refund terjadi (`summary.refund_total`, `summary.total = gross_total − refund_total`); kas seharusnya shift
  = modal awal + penerimaan tunai + kas masuk − kas keluar − refund tunai; selisih kas = kas fisik − kas seharusnya, null
  selama shift masih berjalan.
  Tiap baris shift memuat `cash_in`, `cash_out`, `refund_total`, `cash_refund`, sedangkan `cash_movements` memuat rincian
  kas masuk/keluar (waktu, kasir, outlet, jenis, alasan, nominal) untuk shift pada rentang tersebut. `reports/adjustments`
  adalah jejak item void (waktu, alasan, kasir, owner penyetuju), diskon order, dan refund pada rentang tanggal (WIB).
- GET orders/recent?limit=5[&outlet_id=] → transaksi lunas terbaru (maks. limit 20), urut pembayaran terakhir.
  Hanya owner (token perangkat 403).
- GET reviews?limit=50 → {payments, orders} daftar "Perlu ditinjau" (maks. limit 100, hanya owner; token perangkat 403).
  `payments` memuat pembayaran yang sudah diterima tetapi tertahan (`review_reason`: order sudah dibayar lunas/dibatalkan/direfund
  atau shift sudah ditutup); `orders` memuat order bertanda (`review_flags`: harga item berbeda dari menu).
  Pembayaran tertahan tetap tersimpan di `payments`, tetapi tidak mengubah status order, kas shift, maupun laporan penjualan.
- Jejak audit owner tersimpan di `audit_logs` (pelaku: user id + email): penyesuaian stok (`ingredients/:id/adjust`),
  perubahan harga produk/pilihan (`product.price`, `modifier.price`), dan perubahan pajak outlet (`outlet.tax`)
  hanya dicatat bila nilainya benar-benar berubah.
- GET subscription → {plan, until, grace_until, grace_days, state: active|grace|expired, days_left}. Tenant baru mendapat
  14 hari; setelah `until` masih ada masa tenggang 7 hari. Selama `expired`, POST sync/push ditolak 402 (transaksi offline
  tetap di perangkat). sync/pull ikut mengirim `subscription` agar aplikasi kasir bisa menampilkan peringatan.
- Khusus perangkat: GET sync/pull · POST sync/push {ops:[{id,type,data}]}
  sync/pull menyertakan `ingredients` (dengan `stock` terkini), `recipes`, `modifierRecipes`, dan `subscription`.

Jenis op: shift.open, shift.close, cash.in, cash.out, order.create, order.add_items, payment.add, item.void, order.refund.
Contoh isi `data` ada di test/sync.test.ts dan lib/sync.ts. Semua id dibuat di perangkat (UUID).
Kirim ops berurutan; yang gagal tetap di antrean. Setiap op.id disimpan bersama hash SHA-256 payload kanonisnya
(`sync_ops.payload_hash`): op.id yang sama dengan payload identik mengembalikan `duplicate`, sedangkan payload berbeda
ditolak dengan error konflik (`retry: false`). Op yang gagal rollback sehingga op.id-nya boleh dikirim ulang setelah diperbaiki.
Setiap op transaksi membawa `employeeId` karyawan aktif pelakunya, termasuk `order.add_items`; pelaku tiap item
dicatat di `order_items.added_by`. Menurut tabel peran: ambil order (`order.create` dan `order.add_items`) boleh semua
peran, sedangkan `payment.add`, `cash.in`/`cash.out`, dan `shift.open`/`shift.close`
hanya boleh kasir atau owner (pelayan ditolak); void item dan diskon > 0 wajib disetujui karyawan aktif berperan owner
(`approvedBy` / `discountApprovedBy`).
`cash.in`/`cash.out` memakai `data {id, shiftId, employeeId, amount, reason, at}`; nominal bilangan bulat positif, alasan wajib
(maks. 200 karakter), dan hanya diterima untuk shift outlet perangkat yang masih berjalan (shift ditutup → gagal).
`cash.in` menambah kas laci, `cash.out` mengurangi kas laci (mis. belanja mendadak atau setoran).
`shift.close` memakai `data {id, employeeId, countedCash, at}`. Satu perangkat hanya boleh memiliki satu shift terbuka;
`shift.open` kedua pada perangkat yang sama ditolak 409 dan dijaga juga oleh index unik.
`order.create` menerima `orderType` (`dine_in` bawaan, atau `takeaway`; takeaway tidak boleh memakai `tableId`).
Bila `tableId` diisi, meja harus milik outlet perangkat pengirim.
`discount` > 0 wajib menyertakan `discountApprovedBy` berisi id karyawan aktif berperan owner; tanpa itu op gagal.
Harga dasar item yang berbeda dari menu tetap diterima (total memakai harga dari perangkat) dan order ditandai di
`orders.review_flags` untuk ditinjau owner. Sebaliknya modifier/varian divalidasi ketat: pilihan harus ada, grupnya
terhubung ke produk yang dipesan, jumlah pilihan memenuhi `min_select`/`max_select`, serta nama dan harganya diambil
dari master data (harga dari klien yang berbeda ditolak). Snapshot nama dan harga modifier disimpan pada
`order_item_modifiers`, sehingga perubahan master di kemudian hari tidak mengubah transaksi historis.
`payment.add` memakai `data {id, orderId, employeeId, shiftId?, method, amount, at}`; `method` salah satu dari
`cash`, `qris`, `transfer`, nominal bilangan bulat positif. Pembayaran `cash` wajib menyertakan `shiftId` milik outlet
dan perangkat pengirim yang masih ada; `qris`/`transfer` tetap boleh tanpa `shiftId` (bila diisi harus shift outlet
perangkat). Pembayaran untuk order yang masih `open` dengan shift berjalan diterapkan normal (pembayaran gabungan boleh
selama totalnya tidak melebihi sisa tagihan). Bila order sudah lunas/batal/refund atau shift sudah ditutup, pembayaran
tetap disimpan dengan `payments.review_reason` terisi dan muncul di `GET reviews` tanpa mengubah status order atau laporan.
Server mencatat `device_id` perangkat pengirim pada order, shift, pembayaran, mutasi kas, dan refund, serta `employee_id`
karyawan pelaku pada order, pembayaran, mutasi kas, `opened_by`/`closed_by` shift, dan `order_items.added_by`.
`item.void` dengan `stock: 'return'` mengembalikan stok lewat `stock_movements` (`void_return`); selain itu barang dianggap
terbuang: stok dikembalikan lalu dicatat `void_discard` dengan jumlah yang sama sehingga net nol tetapi ada jejak.
`order.refund` {id, orderId, employeeId, approvedBy, reason, method (cash|qris|transfer), shiftId?, stock? ('return'|'discard'), at}
hanya untuk order `paid`, wajib persetujuan owner aktif; total mengikuti `orders.total`, order berubah menjadi `refunded`
(satu kali per order), `stock: 'return'` mengembalikan stok item yang tidak di-void lewat `refund_return`.
Refund `method: 'cash'` wajib menyertakan `shiftId` berisi shift outlet perangkat yang masih berjalan dan mengurangi kas
seharusnya shift tersebut; refund `qris`/`transfer` boleh tanpa `shiftId`.

## Dashboard (app/)
Daftar owner baru (`/register`), Login owner (`/login`), Ringkasan, Produk & Kategori, Varian & Tambahan, Stok Bahan, Meja, Karyawan, Laporan (penjualan harian & rekap shift), Perlu Ditinjau, Pengaturan (outlet, pajak, struk, perangkat).
Semua halaman dashboard ada di grup `app/(dashboard)/` dan dijaga oleh layout: tanpa sesi owner yang sah
akan dialihkan ke `/login`. Login memakai `POST /api/v1/auth/login` lewat route handler `app/api/auth/login`;
token disimpan di cookie `httpOnly` (`devoz_session`, 7 hari), dan `POST /api/auth/logout` menghapusnya.
Membutuhkan `DATABASE_URL` dan `AUTH_SECRET` di environment.

Sudah tersambung ke API:
- Pengaturan Outlet: nama outlet, pajak & service charge, pembulatan, footer struk, serta perangkat POS (token perangkat hanya tampil sekali saat dibuat; `PUT /outlets/:id`, `GET/POST/DELETE /devices`).
- Produk & Kategori: tambah/ubah/nonaktifkan produk dan kategori, filter kategori, pencarian, paginasi.
  Form produk bisa menautkan grup varian/tambahan dan mengisi gambar produk (`image_url`), baik diunggah ke Vercel Blob
  lewat `POST /api/upload/product-image` (form multipart `file`, JPG/PNG/WEBP maks. 4 MB, wajib sesi owner) maupun lewat URL,
  dan tabel produk menampilkan badge grup yang dipakai.
  Tombol resep per produk (`GET/PUT /products/:id/recipe`) mengatur jumlah bahan yang dipotong otomatis saat menu terjual;
  daftar resep semua produk dibaca lewat `GET /recipes`.
- Tema: mode terang/gelap diganti lewat tombol di header; pilihan tersimpan di perangkat dan mengikuti tema sistem bila belum dipilih.
- Varian & Tambahan (`/varian`): buat/ubah/nonaktifkan grup pilihan sebagai varian (wajib tepat 1) atau
  tambahan (opsional, maks. 1–20 pilihan), kelola pilihan tiap grup beserta harga tambahannya
  (nama, harga bulat ≥ 0, aktif/nonaktif), filter jenis, pencarian, paginasi, serta lihat berapa produk memakai tiap grup.
- Laporan: penjualan harian, rekap shift, dan tab Void, Diskon & Refund dengan filter tanggal/outlet, plus export CSV di browser.
  Rekap shift menampilkan kas masuk/keluar per shift, refund, kas seharusnya, selisih, serta rincian mutasi kas beserta alasannya.
- Perlu Ditinjau (`/perlu-ditinjau`): daftar pembayaran yang sudah diterima tetapi tertahan (order lunas/batal/refund atau
  shift tutup) dan order yang harga itemnya berbeda dari menu, lengkap dengan alasan dan nominal
  (`GET /reviews`).
- Pengaturan Outlet menampilkan kartu langganan (paket, tanggal berakhir, status aktif/masa tenggang/kedaluwarsa) dan tab
  Akun & Keamanan untuk ganti password serta tombol "Keluar dari semua sesi".
- Notifikasi di header dihitung dari jumlah bahan aktif yang stoknya menipis (stok ≤ minimum) ditambah jumlah catatan
  Perlu Ditinjau (pembayaran tertahan + order bertanda); panelnya menautkan ke Inventori Bahan dan Perlu Ditinjau.
- Semua halaman dashboard memakai loading skeleton (`app/(dashboard)/loading.tsx`), error boundary (`app/(dashboard)/error.tsx`),
  dan komponen empty state bersama; halaman auth memakai `app/loading.tsx` dan `app/error.tsx`.
- Inventori Bahan: tambah/ubah/nonaktifkan bahan, filter status (menipis, habis, aman, nonaktif), pencarian,
  paginasi, penyesuaian stok masuk/keluar dengan alasan wajib (`POST /ingredients/:id/adjust`), dan export CSV.
  Stok dihitung dari jumlah `stock_movements` per bahan; status menipis bila stok ≤ `min_qty`.
- Ringkasan: total penjualan, transaksi, rata-rata struk, item terjual (hari ini vs kemarin), tren per jam,
  stok bahan menipis, transaksi lunas terbaru, plus export CSV ringkasan.
- Karyawan: tambah/ubah/nonaktifkan karyawan, peran (`owner`, `kasir`, `pelayan`), filter peran & status, pencarian, paginasi.
  PIN 4–6 angka wajib saat menambah karyawan dan opsional saat mengubah (dikosongkan = PIN lama tetap); API menyimpan hash
  dan tidak pernah mengembalikan `pin_hash` (`GET/POST/PUT/DELETE /employees`). Owner aktif terakhir tidak bisa dinonaktifkan
  atau diturunkan perannya karena void butuh persetujuan owner.
- Meja & Area: tambah/ubah/nonaktifkan meja per outlet, filter per area, pencarian, paginasi, dan ganti nama area
  untuk semua meja di area tersebut. Nama meja wajib (maks. 120 karakter), nama area opsional (maks. 60 karakter),
  outlet harus milik tenant sendiri; API tidak mengembalikan `tenant_id` (`GET/POST/PUT/DELETE /tables`).
  Status terisi/kosong meja mengikuti transaksi di aplikasi kasir, bukan field di endpoint ini.

Cara kerjanya: halaman server memanggil `ownerApi()` di `lib/server-api.ts` memakai token sesi owner dari cookie httpOnly;
perubahan data lewat server action (`actions.ts` di folder halaman) yang memvalidasi input lalu memanggil API yang sama, sehingga aturan RLS tetap berlaku.

## Belum ada
Tampilan persis Stitch, halaman daftar owner di dashboard (pendaftaran saat ini lewat `/register`),
pembayaran/perpanjangan langganan (status langganan baru ditampilkan; perpanjangan lewat database), reset password,
serta aplikasi kasir Flutter + cetak struk/tiket (di luar repo ini).

## Catatan keamanan
- Koneksi `DATABASE_URL` milik pemilik database, tetapi tiap transaksi aplikasi menjalankan `set local role pos_app`
  (tanpa superuser/bypass RLS) sehingga kebijakan RLS tetap berlaku. Jangan ganti ke role yang punya `BYPASSRLS`.
- sync/pull mengirim hash PIN untuk verifikasi offline; PIN pendek bisa ditebak bila perangkat dibongkar.
- Buat minimal satu karyawan role `owner` agar void bisa disetujui.

## UI
Tailwind CSS 3 (`tailwind.config.ts`, `app/globals.css`). Sidebar dan header global ada di `components/` dan dipasang sekali di `app/layout.tsx`.
Menu sidebar diatur di `lib/nav.ts`. Folder `design/` hanya referensi.
