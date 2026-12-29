'use client';
import { useState } from 'react';
import { Badge, Icon, Item, PageHeader } from '../../../components/ui';

const TABS = ['Profil Outlet', 'Pajak & Service', 'Struk & Nota', 'Metode Pembayaran', 'Perangkat POS', 'Langganan'];

function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block space-y-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs font-semibold">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

function Toggle({ name, sub, on = true }: { name: string; sub: string; on?: boolean }) {
  return (
    <label className="flex items-center justify-between gap-3 py-2">
      <Item name={name} sub={sub} />
      <input type="checkbox" defaultChecked={on} className="h-4 w-4 accent-primary" />
    </label>
  );
}

export default function Page() {
  const [tab, setTab] = useState(TABS[0]);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [header, setHeader] = useState('Selamat Datang di DevOz Resto');
  const [footer, setFooter] = useState('Terima kasih atas kunjungan Anda! Silakan datang kembali. Instagram: @devoz.resto');

  return (
    <>
      <PageHeader title="Pengaturan Outlet" desc="Profil, pajak, struk, pembayaran, dan perangkat." />
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px whitespace-nowrap border-b-2 px-2.5 py-2 text-xs font-semibold ${tab === t ? 'border-primary text-primary' : 'border-transparent text-slate-500'}`}>{t}</button>
        ))}
      </div>

      {/* Semua tab tetap terpasang agar isian tidak hilang saat pindah tab */}
      <form className="card max-w-3xl p-4" onChange={() => { setDirty(true); setSaved(false); }}
        onReset={() => { setDirty(false); setHeader('Selamat Datang di DevOz Resto'); setFooter('Terima kasih atas kunjungan Anda! Silakan datang kembali. Instagram: @devoz.resto'); }}
        onSubmit={(e) => { e.preventDefault(); setDirty(false); setSaved(true); }}>

        <div hidden={tab !== TABS[0]}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama Outlet" hint="Tampil di aplikasi kasir."><input className="input" defaultValue="DevOz Resto & Cafe Sudirman" /></Field>
            <Field label="Kategori Usaha">
              <select className="input">{['Restoran & Cafe', 'Retail / Toko Kelontong', 'Coffee Shop', 'Salon & Barbershop'].map((o) => <option key={o}>{o}</option>)}</select>
            </Field>
            <Field label="Nomor Telepon"><input className="input" type="tel" defaultValue="021-5558932" /></Field>
            <Field label="Email Bisnis"><input className="input" type="email" defaultValue="sudirman@devozpos.id" /></Field>
            <Field label="Alamat Lengkap" wide><textarea rows={2} className="input !h-auto py-1.5" defaultValue="Jl. Jendral Sudirman No. Kav 52-53, Senayan, Kebayoran Baru, Jakarta Selatan 12190" /></Field>
            <Field label="Logo Outlet" hint="PNG, JPG, atau SVG, maks 2MB. Rekomendasi 500×500px." wide><input type="file" accept=".png,.jpg,.jpeg,.svg" className="block text-xs" /></Field>
          </div>
        </div>

        <div hidden={tab !== TABS[1]}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="PPN (%)"><input className="input" type="number" defaultValue={11} /></Field>
            <Field label="Biaya Layanan (%)"><input className="input" type="number" defaultValue={5} /></Field>
            <Field label="Metode Perhitungan Pajak" wide>
              <select className="input">
                <option>Pajak dihitung setelah Service Charge (Subtotal + Service + PPN)</option>
                <option>Pajak dihitung terpisah (Subtotal + PPN + Service)</option>
              </select>
            </Field>
          </div>
        </div>

        <div hidden={tab !== TABS[2]}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <Field label="Header Struk"><input className="input" value={header} onChange={(e) => setHeader(e.target.value)} /></Field>
              <Field label="Footer Struk"><textarea rows={3} className="input !h-auto py-1.5" value={footer} onChange={(e) => setFooter(e.target.value)} /></Field>
              <Toggle name="Cetak Logo" sub="Logo di struk thermal" />
              <Toggle name="Nama Kasir & Meja" sub="Tampilkan di struk" />
            </div>
            <div className="rounded-md border border-dashed border-slate-300 p-3 text-center font-mono text-[11px]">
              <p className="font-bold">DEVOZ RESTO & CAFE</p>
              <p>{header}</p>
              <p className="my-2 border-y border-dashed border-slate-300 py-2">1x Wagyu Steak — Rp 150.000<br />2x Ice Lemon Tea — Rp 50.000<br /><b>TOTAL Rp 200.000</b></p>
              <p>{footer}</p>
            </div>
          </div>
        </div>

        <div hidden={tab !== TABS[3]} className="divide-y divide-slate-100">
          <Toggle name="QRIS" sub="GoPay, OVO, Dana, BCA, ShopeePay" />
          <Toggle name="Tunai" sub="Pembayaran di laci kasir" />
          <Toggle name="Transfer Bank BCA" sub="Rek. 5421983821 a.n. PT DevOz" />
          <Toggle name="Mesin EDC (Debit/Kredit)" sub="BCA, Mandiri, BRI, BNI" />
        </div>

        <div hidden={tab !== TABS[4]} className="space-y-2">
          {[['iPad Pro Kasir 1', 'Terakhir sinkron: barusan', 'Online', 'Kelola'], ['Printer Thermal Epson TM-T82', 'Dapur Utama & Kasir Depan', 'Bluetooth', 'Test Print']].map(([name, sub, status, action]) => (
            <div key={name} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-2.5">
              <Item name={name} sub={sub} />
              <div className="flex items-center gap-2"><Badge tone="green">{status}</Badge><button type="button" className="btn-outline">{action}</button><button type="button" className="btn-outline text-red-600">Putuskan</button></div>
            </div>
          ))}
          <button type="button" className="btn-outline"><Icon name="add" />Hubungkan Perangkat</button>
        </div>

        <div hidden={tab !== TABS[5]} className="space-y-2">
          <Badge tone="green">Aktif</Badge>
          <p className="text-sm font-bold">Enterprise Pro Plan</p>
          <p className="text-xs text-slate-500">Berlaku sampai 31 Desember 2025</p>
          <ul className="list-disc pl-4 text-xs"><li>Transaksi tanpa batas</li><li>Sinkronisasi cloud real-time</li><li>Dukungan prioritas 24/7</li></ul>
          <button type="button" className="btn-primary">Perpanjang Langganan</button>
        </div>

        {tab !== TABS[4] && tab !== TABS[5] && (
          <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            {saved && <span role="status" className="mr-auto text-xs text-emerald-700">Perubahan disimpan (masih simulasi).</span>}
            {dirty && <span className="mr-auto text-xs text-amber-700">Ada perubahan yang belum disimpan.</span>}
            <button type="reset" className="btn-outline">Batalkan</button>
            <button type="submit" className="btn-primary">Simpan Perubahan</button>
          </div>
        )}
      </form>
    </>
  );
}
