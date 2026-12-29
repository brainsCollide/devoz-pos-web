# pos-web (backend)

## Jalankan
1. `npm install`, salin `.env.example` ke `.env`, isi nilainya.
2. Buat database `pos`, lalu `node --env-file=.env scripts/migrate.mjs`.
3. Di psql: `create role pos_app login password '...';` lalu jalankan `db/grants.sql`.
4. `npm run dev` · tes: `npm test`

## Endpoint (/api/v1, header `Authorization: Bearer <token>`)
- POST auth/register {email,password,business} · auth/login
- GET/POST categories, products, tables, ingredients, employees · PUT/DELETE {resource}/:id (DELETE = nonaktifkan)
- PUT products/:id/recipe {items:[{ingredient_id,qty}]} · POST ingredients/:id/adjust {qty,reason}
- GET outlets · PUT outlets/:id (service_bp/tax_bp: 1000 = 10%)
- GET/POST devices {outlet_id,name} · DELETE devices/:id
- GET reports/daily?date=YYYY-MM-DD[&outlet_id=] → {date, summary, hours, methods, top_products}
  · reports/shifts?from=YYYY-MM-DD&to=YYYY-MM-DD[&outlet_id=] → {from, to, shifts, totals}
  Hanya owner (token perangkat 403). Penjualan harian = order lunas menurut pembayaran terakhir (WIB);
  selisih kas shift = kas fisik − (modal awal + penerimaan tunai), null selama shift masih berjalan.
- Khusus perangkat: GET sync/pull · POST sync/push {ops:[{id,type,data}]}

Jenis op: shift.open, shift.close, order.create, order.add_items, payment.add, item.void.
Contoh isi `data` ada di test/sync.test.ts dan lib/sync.ts. Semua id dibuat di perangkat (UUID).
Kirim ops berurutan; yang gagal tetap di antrean.

## Dashboard (app/)
Login/daftar, Ringkasan, Menu (kategori, resep), Stok Bahan, Meja, Karyawan, Laporan (penjualan harian & rekap shift), Pengaturan (outlet, pajak, struk, perangkat).
Halaman dashboard masih memakai data contoh; laporan sudah punya endpoint backend, tinggal disambungkan lewat login owner.

## Belum ada
Tampilan persis Stitch, login owner di dashboard, sambungan dashboard ke API, varian/tambahan,
refund, kas masuk/keluar, upload gambar, pengaturan metode pembayaran dan langganan, export
laporan, reset password, dark mode.

## Catatan keamanan
- Aplikasi harus konek sebagai `pos_app`, bukan superuser (RLS tidak berlaku untuk superuser).
- sync/pull mengirim hash PIN untuk verifikasi offline; PIN pendek bisa ditebak bila perangkat dibongkar.
- Buat minimal satu karyawan role `owner` agar void bisa disetujui.

## UI
Tailwind CSS 3 (`tailwind.config.ts`, `app/globals.css`). Sidebar dan header global ada di `components/` dan dipasang sekali di `app/layout.tsx`.
Menu sidebar diatur di `lib/nav.ts`. Data halaman masih contoh. Folder `design/` hanya referensi.
