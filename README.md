# pos-web (backend)

## Jalankan
1. `npm install`, salin `.env.example` ke `.env`, isi nilainya.
2. Buat database `pos` di psql sebagai admin.
3. `node --env-file=.env scripts/migrate.mjs` — membuat role `pos_app` (tanpa login, tanpa bypass RLS) bila belum ada, lalu menjalankan `db/schema.sql`, migrasi bernomor (`db/002_security.sql`), dan `db/grants.sql`. Jalankan sekali di database kosong.
4. `npm run dev` · tes: `npm test`

## Endpoint (/api/v1, header `Authorization: Bearer <token>`)
- POST auth/register {email,password,business} · auth/login
- GET/POST categories, products, tables, ingredients, employees, modifier-groups, modifiers · PUT/DELETE {resource}/:id (DELETE = nonaktifkan)
- PUT products/:id/recipe {items:[{ingredient_id,qty}]} · POST ingredients/:id/adjust {qty,reason}
- modifier-groups: {name, min_select, max_select} (varian = 1..1, tambahan = 0..N) · modifiers: {group_id, name, price}
- PUT products/:id/groups {group_ids} (mengganti seluruh grup produk) · GET products/:id/groups · GET product-groups (semua tautan tenant)
- GET outlets · PUT outlets/:id (service_bp/tax_bp: 1000 = 10%)
- GET/POST devices {outlet_id,name} · DELETE devices/:id
- GET reports/daily?date=YYYY-MM-DD[&outlet_id=] → {date, summary, hours, methods, top_products}
  · reports/shifts?from=YYYY-MM-DD&to=YYYY-MM-DD[&outlet_id=] → {from, to, shifts, cash_movements, totals}
  Hanya owner (token perangkat 403). Penjualan harian = order lunas menurut pembayaran terakhir (WIB);
  kas seharusnya shift = modal awal + penerimaan tunai + kas masuk − kas keluar; selisih kas = kas fisik − kas seharusnya,
  null selama shift masih berjalan. Tiap baris shift memuat `cash_in` dan `cash_out`, sedangkan `cash_movements`
  memuat rincian kas masuk/keluar (waktu, kasir, outlet, jenis, alasan, nominal) untuk shift pada rentang tersebut.
- GET orders/recent?limit=5[&outlet_id=] → transaksi lunas terbaru (maks. limit 20), urut pembayaran terakhir.
  Hanya owner (token perangkat 403).
- Khusus perangkat: GET sync/pull · POST sync/push {ops:[{id,type,data}]}

Jenis op: shift.open, shift.close, cash.in, cash.out, order.create, order.add_items, payment.add, item.void.
Contoh isi `data` ada di test/sync.test.ts dan lib/sync.ts. Semua id dibuat di perangkat (UUID).
Kirim ops berurutan; yang gagal tetap di antrean.
Setiap op transaksi membawa `employeeId` karyawan aktif pelakunya. Menurut tabel peran: ambil order
(`order.create`) boleh semua peran, sedangkan `payment.add`, `cash.in`/`cash.out`, dan `shift.open`/`shift.close`
hanya boleh kasir atau owner (pelayan ditolak); void item dan diskon > 0 wajib disetujui karyawan aktif berperan owner
(`approvedBy` / `discountApprovedBy`).
`cash.in`/`cash.out` memakai `data {id, shiftId, employeeId, amount, reason, at}`; nominal bilangan bulat positif, alasan wajib
(maks. 200 karakter), dan hanya diterima untuk shift outlet perangkat yang masih berjalan (shift ditutup → gagal).
`cash.in` menambah kas laci, `cash.out` mengurangi kas laci (mis. belanja mendadak atau setoran).
`shift.close` memakai `data {id, employeeId, countedCash, at}`.
`order.create` menerima `orderType` (`dine_in` bawaan, atau `takeaway`; takeaway tidak boleh memakai `tableId`).
`discount` > 0 wajib menyertakan `discountApprovedBy` berisi id karyawan aktif berperan owner; tanpa itu op gagal.
`payment.add` memakai `data {id, orderId, employeeId, shiftId?, method, amount, at}`; `method` salah satu dari
`cash`, `qris`, `transfer`, nominal bilangan bulat positif, order harus masih `open` (order lunas atau batal ditolak),
pembayaran gabungan boleh selama totalnya tidak melebihi sisa tagihan, dan `shiftId` (bila diisi) harus shift outlet
perangkat yang masih berjalan.
Server mencatat `device_id` perangkat pengirim pada order, shift, pembayaran, dan mutasi kas, serta `employee_id`
karyawan pelaku pada order, pembayaran, mutasi kas, `opened_by`/`closed_by` shift.

## Dashboard (app/)
Daftar owner baru (`/register`), Login owner (`/login`), Ringkasan, Produk & Kategori, Varian & Tambahan, Stok Bahan, Meja, Karyawan, Laporan (penjualan harian & rekap shift), Pengaturan (outlet, pajak, struk, perangkat).
Semua halaman dashboard ada di grup `app/(dashboard)/` dan dijaga oleh layout: tanpa sesi owner yang sah
akan dialihkan ke `/login`. Login memakai `POST /api/v1/auth/login` lewat route handler `app/api/auth/login`;
token disimpan di cookie `httpOnly` (`devoz_session`, 7 hari), dan `POST /api/auth/logout` menghapusnya.
Membutuhkan `DATABASE_URL` dan `AUTH_SECRET` di environment.

Sudah tersambung ke API:
- Pengaturan Outlet: nama outlet, pajak & service charge, pembulatan, footer struk, serta perangkat POS (token perangkat hanya tampil sekali saat dibuat; `PUT /outlets/:id`, `GET/POST/DELETE /devices`).
- Produk & Kategori: tambah/ubah/nonaktifkan produk dan kategori, filter kategori, pencarian, paginasi.
  Form produk bisa menautkan grup varian/tambahan dan mengisi URL gambar produk (`image_url`), dan tabel produk menampilkan badge grup yang dipakai.
  Tombol resep per produk (`GET/PUT /products/:id/recipe`) mengatur jumlah bahan yang dipotong otomatis saat menu terjual;
  daftar resep semua produk dibaca lewat `GET /recipes`.
- Tema: mode terang/gelap diganti lewat tombol di header; pilihan tersimpan di perangkat dan mengikuti tema sistem bila belum dipilih.
- Varian & Tambahan (`/varian`): buat/ubah/nonaktifkan grup pilihan sebagai varian (wajib tepat 1) atau
  tambahan (opsional, maks. 1–20 pilihan), kelola pilihan tiap grup beserta harga tambahannya
  (nama, harga bulat ≥ 0, aktif/nonaktif), filter jenis, pencarian, paginasi, serta lihat berapa produk memakai tiap grup.
- Laporan: penjualan harian & rekap shift dengan filter tanggal/outlet, plus export CSV di browser.
  Rekap shift menampilkan kas masuk/keluar per shift, kas seharusnya, selisih, serta rincian mutasi kas beserta alasannya.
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
refund/pembatalan order yang sudah lunas, langganan + masa tenggang, reset password,
upload gambar ke storage (gambar produk saat ini berupa URL), serta aplikasi kasir Flutter + cetak struk/tiket (di luar repo ini).

## Catatan keamanan
- Koneksi `DATABASE_URL` milik pemilik database, tetapi tiap transaksi aplikasi menjalankan `set local role pos_app`
  (tanpa superuser/bypass RLS) sehingga kebijakan RLS tetap berlaku. Jangan ganti ke role yang punya `BYPASSRLS`.
- sync/pull mengirim hash PIN untuk verifikasi offline; PIN pendek bisa ditebak bila perangkat dibongkar.
- Buat minimal satu karyawan role `owner` agar void bisa disetujui.

## UI
Tailwind CSS 3 (`tailwind.config.ts`, `app/globals.css`). Sidebar dan header global ada di `components/` dan dipasang sekali di `app/layout.tsx`.
Menu sidebar diatur di `lib/nav.ts`. Folder `design/` hanya referensi.
