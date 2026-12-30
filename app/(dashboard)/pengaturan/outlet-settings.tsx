'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Icon, Item, PageHeader } from '../../../components/ui';
import { formatRupiah } from '../../../lib/format';
import { calcOrderTotals } from '../../../lib/totals';
import type { Device, Outlet } from '../../../lib/dashboard-types';
import AccountSettings from './account-settings';
import { createDevice, deactivateDevice, saveOutlet } from './actions';

const TABS = [
  { id: 'profil', label: 'Profil Outlet' },
  { id: 'pajak', label: 'Pajak & Service' },
  { id: 'struk', label: 'Struk & Nota' },
  { id: 'perangkat', label: 'Perangkat POS' },
  { id: 'keamanan', label: 'Akun & Keamanan' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const ROUND_OPTIONS = [
  { value: 1, label: 'Tanpa pembulatan (ke Rp 1)' },
  { value: 100, label: 'Ke Rp 100 terdekat' },
  { value: 500, label: 'Ke Rp 500 terdekat' },
  { value: 1000, label: 'Ke Rp 1.000 terdekat' },
];

const bpToPct = (bp: number) => String(bp / 100);

type Notice = { tone: 'ok' | 'error'; text: string } | null;

function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block space-y-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs font-semibold">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

function Toggle({ name, sub, checked, onChange }: { name: string; sub: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex w-full items-center justify-between gap-3 py-1">
      <Item name={name} sub={sub} />
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-primary" />
    </label>
  );
}

export default function OutletSettings({ outlet, devices, email }: { outlet: Outlet; devices: Device[]; email: string }) {
  const router = useRouter();

  const [tab, setTab] = useState<TabId>('profil');
  const [baseline, setBaseline] = useState<Outlet>(outlet);
  const [name, setName] = useState(outlet.name);
  const [servicePct, setServicePct] = useState(bpToPct(outlet.service_bp));
  const [taxPct, setTaxPct] = useState(bpToPct(outlet.tax_bp));
  const [taxInclusive, setTaxInclusive] = useState(outlet.tax_inclusive);
  const [roundTo, setRoundTo] = useState(String(outlet.round_to));
  const [footer, setFooter] = useState(outlet.receipt_footer);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const [deviceName, setDeviceName] = useState('');
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [deviceError, setDeviceError] = useState('');
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);

  const dirty =
    name.trim() !== baseline.name ||
    Math.round(Number(servicePct) * 100) !== baseline.service_bp ||
    Math.round(Number(taxPct) * 100) !== baseline.tax_bp ||
    taxInclusive !== baseline.tax_inclusive ||
    Number(roundTo) !== baseline.round_to ||
    footer.trim() !== baseline.receipt_footer;

  const toBp = (pct: string, maxPct: number) => {
    const n = Number(pct);
    return Math.round((Number.isFinite(n) ? Math.min(Math.max(n, 0), maxPct) : 0) * 100);
  };
  const previewBase = 100000;
  const previewRoundTo = Number(roundTo) > 0 ? Number(roundTo) : 1;
  const preview = calcOrderTotals({
    subtotal: previewBase,
    discount: 0,
    serviceBp: toBp(servicePct, 100),
    taxBp: toBp(taxPct, 10),
    taxInclusive,
    roundTo: previewRoundTo,
  });

  function applyOutlet(data: Outlet) {
    setBaseline(data);
    setName(data.name);
    setServicePct(bpToPct(data.service_bp));
    setTaxPct(bpToPct(data.tax_bp));
    setTaxInclusive(data.tax_inclusive);
    setRoundTo(String(data.round_to));
    setFooter(data.receipt_footer);
  }

  function resetForm() {
    applyOutlet(baseline);
    setNotice(null);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setNotice(null);

    const service = Number(servicePct);
    const tax = Number(taxPct);
    if (!name.trim()) {
      setTab('profil');
      setNotice({ tone: 'error', text: 'Nama outlet wajib diisi.' });
      return;
    }
    if (!Number.isFinite(tax) || tax < 0 || tax > 10) {
      setTab('pajak');
      setNotice({ tone: 'error', text: 'PPN harus antara 0 dan 10%.' });
      return;
    }
    if (!Number.isFinite(service) || service < 0 || service > 100) {
      setTab('pajak');
      setNotice({ tone: 'error', text: 'Biaya layanan harus antara 0 dan 100%.' });
      return;
    }

    setSaving(true);
    const res = await saveOutlet({
      outletId: baseline.id,
      name: name.trim(),
      servicePct: service,
      taxPct: tax,
      taxInclusive,
      roundTo: Number(roundTo),
      receiptFooter: footer.trim(),
    });
    setSaving(false);
    if (!res.ok) {
      setNotice({ tone: 'error', text: res.error });
      return;
    }
    applyOutlet(res.data);
    setNotice({ tone: 'ok', text: 'Perubahan disimpan.' });
    router.refresh();
  }

  async function connectDevice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (deviceBusy) return;
    setDeviceError('');
    if (!deviceName.trim()) {
      setDeviceError('Nama perangkat wajib diisi.');
      return;
    }
    setDeviceBusy(true);
    const res = await createDevice({ outletId: baseline.id, name: deviceName.trim() });
    setDeviceBusy(false);
    if (!res.ok) {
      setDeviceError(res.error);
      return;
    }
    setDeviceName('');
    setNewToken(res.data.token);
    setCopied(false);
    router.refresh();
  }

  async function copyToken() {
    if (!newToken) return;
    try {
      await navigator.clipboard.writeText(newToken);
      setCopied(true);
      setDeviceError('');
    } catch {
      setDeviceError('Gagal menyalin otomatis. Pilih token lalu salin manual.');
    }
  }

  async function disconnect(id: string) {
    if (disconnectingId) return;
    setDeviceError('');
    setDisconnectingId(id);
    const res = await deactivateDevice(id);
    setDisconnectingId(null);
    setConfirmId(null);
    if (!res.ok) {
      setDeviceError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <PageHeader title="Pengaturan Outlet" desc="Profil, pajak, struk, dan perangkat outlet." />

      <div role="tablist" aria-label="Bagian pengaturan" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`settings-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="settings-panel"
            onClick={() => setTab(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-2.5 py-2 text-xs font-semibold ${tab === t.id ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`}>
        <form className="card max-w-3xl p-4" hidden={tab === 'perangkat' || tab === 'keamanan'} onSubmit={onSubmit} noValidate>
          <div hidden={tab !== 'profil'}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nama Outlet" hint="Tampil di aplikasi kasir, struk, dan header dashboard." wide>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" />
              </Field>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              Data kontak, alamat, kategori usaha, dan logo outlet belum didukung backend.
            </p>
          </div>

          <div hidden={tab !== 'pajak'}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="PPN (%)" hint="0–10%. Dihitung setelah service charge.">
                <input className="input" type="number" min={0} max={10} step={0.01} inputMode="decimal" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} />
              </Field>
              <Field label="Biaya Layanan (%)" hint="0–100%, dihitung dari subtotal setelah diskon.">
                <input className="input" type="number" min={0} max={100} step={0.01} inputMode="decimal" value={servicePct} onChange={(e) => setServicePct(e.target.value)} />
              </Field>
              <Field label="Pembulatan Total" hint="Total dibulatkan ke kelipatan terdekat.">
                <select className="input" value={roundTo} onChange={(e) => setRoundTo(e.target.value)}>
                  {ROUND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <div className="flex items-end pb-1">
                <Toggle name="Harga termasuk PPN" sub="PPN sudah ada di harga jual; komponen pajak dihitung dari total." checked={taxInclusive} onChange={setTaxInclusive} />
              </div>
            </div>
            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
              <p className="font-semibold text-slate-700">Simulasi subtotal {formatRupiah(previewBase)}</p>
              <p className="mt-1">
                Service {formatRupiah(preview.service)} · PPN{' '}
                {taxInclusive
                  ? preview.tax > 0 ? `termasuk ${formatRupiah(preview.tax)}` : 'termasuk harga'
                  : formatRupiah(preview.tax)} · Pembulatan{' '}
                {formatRupiah(preview.rounding)} →{' '}
                <span className="font-bold text-primary">{formatRupiah(preview.total)}</span>
              </p>
              <p className="mt-1 text-slate-500">Urutan perhitungan sama dengan kasir: subtotal − diskon, + service, + PPN, lalu pembulatan.</p>
            </div>
          </div>

          <div hidden={tab !== 'struk'}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <Field label="Footer Struk" hint="Maks. 500 karakter. Tampil di bagian bawah struk.">
                  <textarea rows={4} className="input !h-auto py-1.5" maxLength={500} value={footer} onChange={(e) => setFooter(e.target.value)} />
                </Field>
                <p className="text-[11px] leading-relaxed text-slate-500">Nama outlet di bagian atas struk mengikuti Profil Outlet.</p>
              </div>
              <div className="rounded-md border border-dashed border-slate-300 p-3 text-center font-mono text-[11px]">
                <p className="font-bold uppercase">{name.trim() || baseline.name}</p>
                <p className="my-2 border-y border-dashed border-slate-300 py-2">
                  1x Kopi Susu Gula Aren — Rp 22.000<br />2x Croissant Almond — Rp 50.000<br /><b>TOTAL Rp 72.000</b>
                </p>
                <p className="whitespace-pre-wrap break-words">{footer.trim() || 'Terima kasih atas kunjungan Anda!'}</p>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Pratinjau struk. Item mengikuti transaksi asli di aplikasi kasir.</p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
            {notice?.tone === 'ok' && <span role="status" className="mr-auto text-xs text-emerald-700">{notice.text}</span>}
            {notice?.tone === 'error' && <span role="alert" className="mr-auto text-xs text-red-600">{notice.text}</span>}
            {!notice && dirty && <span className="mr-auto text-xs text-amber-700">Ada perubahan yang belum disimpan.</span>}
            <button type="button" className="btn-outline" onClick={resetForm} disabled={saving || !dirty}>Batalkan</button>
            <button type="submit" className="btn-primary" disabled={saving || !dirty}>{saving ? 'Menyimpan…' : 'Simpan Perubahan'}</button>
          </div>
        </form>

        {tab === 'perangkat' && (
          <div className="max-w-3xl space-y-3">
            {newToken && (
              <section className="rounded-md border border-amber-200 bg-amber-50 p-3" aria-labelledby="device-token-title">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-48 flex-1">
                    <h2 id="device-token-title" className="text-xs font-bold text-amber-800">Token perangkat dibuat — salin sekarang</h2>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-amber-700">
                      Token hanya ditampilkan sekali dan berlaku 365 hari. Masukkan ke aplikasi kasir untuk masuk sebagai perangkat outlet ini.
                    </p>
                  </div>
                  <button type="button" className="btn-outline" onClick={copyToken}>
                    <Icon name={copied ? 'check' : 'content_copy'} />{copied ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
                <input
                  readOnly
                  value={newToken}
                  aria-label="Token perangkat"
                  onFocus={(e) => e.currentTarget.select()}
                  className="input mt-2 font-mono !text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => { setNewToken(null); setCopied(false); }}
                  className="mt-2 text-[11px] font-semibold text-amber-800 underline"
                >
                  Selesai, sembunyikan token
                </button>
              </section>
            )}

            <section className="card p-4">
              <h2 className="font-bold">Hubungkan Perangkat</h2>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Aplikasi kasir masuk memakai token perangkat, lalu sinkron lewat sync/push dan sync/pull.
              </p>
              <form onSubmit={connectDevice} noValidate className="mt-3 flex flex-wrap items-end gap-2">
                <label className="min-w-48 flex-1 space-y-1">
                  <span className="text-xs font-semibold">Nama perangkat</span>
                  <input className="input" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} maxLength={80} placeholder="mis. Kasir 1 — iPad" />
                </label>
                <button type="submit" className="btn-primary" disabled={deviceBusy}>
                  <Icon name="add" />{deviceBusy ? 'Membuat…' : 'Hubungkan Perangkat'}
                </button>
              </form>
              {deviceError && <p role="alert" className="mt-2 text-xs text-red-600">{deviceError}</p>}
            </section>

            <section className="card overflow-hidden">
              <h2 className="border-b border-slate-200 p-3 font-bold">Daftar Perangkat</h2>
              {devices.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">Belum ada perangkat terhubung.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {devices.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                      <Item name={d.name} sub={d.active ? 'Aktif — bisa sinkron dan bertransaksi' : 'Dinonaktifkan — token tidak berlaku lagi'} />
                      <div className="flex items-center gap-2">
                        <Badge tone={d.active ? 'green' : 'gray'}>{d.active ? 'Aktif' : 'Nonaktif'}</Badge>
                        {d.active && (confirmId === d.id ? (
                          <>
                            <button type="button" className="btn-primary !bg-[#dc2626] hover:!bg-[#b91c1c]" disabled={disconnectingId === d.id} onClick={() => disconnect(d.id)}>
                              {disconnectingId === d.id ? 'Memutus…' : 'Ya, putuskan'}
                            </button>
                            <button type="button" className="btn-outline" onClick={() => setConfirmId(null)} disabled={disconnectingId === d.id}>Batal</button>
                          </>
                        ) : (
                          <button type="button" className="btn-outline text-red-600" onClick={() => { setConfirmId(d.id); setDeviceError(''); }}>Putuskan</button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {tab === 'keamanan' && <AccountSettings email={email} />}
      </div>
    </>
  );
}
