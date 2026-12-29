import { Badge, Icon, Item, Stats, Table } from '../../../components/ui';
import { formatRupiah, formatRupiahSigned } from '../../../lib/format';
import { formatDateWib, formatTimeWib, type ShiftReport, type ShiftRow } from './data';

function Difference({ shift }: { shift: ShiftRow }) {
  if (shift.difference === null) return <Badge tone="gray">—</Badge>;
  if (shift.difference === 0) return <Badge tone="green">Sesuai</Badge>;
  return <Badge tone={shift.difference < 0 ? 'red' : 'amber'}>{formatRupiahSigned(shift.difference)}</Badge>;
}

function CashMutation({ shift }: { shift: ShiftRow }) {
  if (shift.cash_in === 0 && shift.cash_out === 0) return <span className="text-slate-400">—</span>;
  return (
    <div>
      {shift.cash_in > 0 && <p className="font-semibold tabular-nums text-emerald-700">+{formatRupiah(shift.cash_in)}</p>}
      {shift.cash_out > 0 && <p className="font-semibold tabular-nums text-red-600">−{formatRupiah(shift.cash_out)}</p>}
    </div>
  );
}

export default function ShiftReportView({ report, from, to, onFromChange, onToChange }: {
  report: ShiftReport;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}) {
  const { shifts, totals } = report;
  const cashMovements = report.cash_movements ?? [];
  const closedCount = totals.shifts - totals.open;

  return (
    <div className="flex flex-col gap-3">
      <section className="card flex flex-wrap items-end justify-between gap-2 p-3">
        <div>
          <h2 className="font-bold">Rekap Shift</h2>
          <p className="text-[11px] text-slate-500">Shift yang dibuka pada rentang tanggal (WIB).</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <label htmlFor="report-from" className="text-xs font-semibold text-slate-600">Dari</label>
          <input id="report-from" type="date" value={from} onChange={(e) => onFromChange(e.target.value)} className="input w-36" />
          <label htmlFor="report-to" className="text-xs font-semibold text-slate-600">Sampai</label>
          <input id="report-to" type="date" value={to} onChange={(e) => onToChange(e.target.value)} className="input w-36" />
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-md border border-primary-soft bg-primary-soft p-3 text-xs leading-relaxed text-slate-700">
        <Icon name="lock" className="mt-px shrink-0 text-primary" />
        <p>
          <span className="font-semibold text-primary">Khusus owner.</span> Kasir tidak bisa membuka laporan atau melihat
          selisih kas. Saat tutup shift, kasir mengisi kas fisik tanpa melihat kas seharusnya (tutup buta).
        </p>
      </div>

      <Stats items={[
        { label: 'Penjualan Shift', value: formatRupiah(totals.total_sales), icon: 'payments', note: `${totals.shifts} shift · ${closedCount} ditutup` },
        {
          label: 'Penerimaan Tunai',
          value: formatRupiah(totals.cash_sales),
          icon: 'account_balance_wallet',
          note: `Masuk ${formatRupiah(totals.cash_in)} · Keluar ${formatRupiah(totals.cash_out)}`,
        },
        {
          label: 'Selisih Kas',
          value: formatRupiahSigned(totals.difference),
          icon: 'error',
          note: totals.difference < 0 ? 'Kas kurang dari seharusnya' : totals.difference > 0 ? 'Kas lebih dari seharusnya' : 'Semua shift sesuai',
        },
        { label: 'Shift Berjalan', value: String(totals.open), icon: 'schedule', note: totals.open ? 'Belum ditutup' : 'Semua sudah ditutup' },
      ]} />

      <section className="card overflow-hidden">
        {shifts.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Belum ada shift pada rentang tanggal ini.</p>
        ) : (
          <>
            <p className="px-3 pt-2 text-[11px] text-slate-500 lg:hidden">
              Geser tabel ke samping untuk melihat mutasi kas, kas fisik, selisih, dan status.
            </p>
            <Table
              head={['Kasir', 'Waktu', 'Modal Awal', 'Penjualan', 'Kas Masuk / Keluar', 'Kas Seharusnya', 'Kas Fisik', 'Selisih', 'Status']}
              rows={shifts.map((s) => [
                <Item key="kasir" name={s.cashier_name} sub={s.outlet_name} />,
                <div key="waktu">
                  <p className="font-semibold">{formatTimeWib(s.opened_at)}</p>
                  <p className="text-[11px] text-slate-500">{s.closed_at ? `sampai ${formatTimeWib(s.closed_at)}` : 'masih berjalan'}</p>
                </div>,
                formatRupiah(s.opening_cash),
                <div key="jual">
                  <p className="font-semibold tabular-nums">{formatRupiah(s.total_sales)}</p>
                  <p className="text-[11px] text-slate-500">Tunai {formatRupiah(s.cash_sales)}</p>
                  {s.refund_total > 0 && (
                    <p className="text-[11px] font-semibold tabular-nums text-red-600">Refund −{formatRupiah(s.refund_total)}</p>
                  )}
                </div>,
                <CashMutation key="mutasi" shift={s} />,
                formatRupiah(s.expected_cash),
                <div key="fisik">
                  {s.counted_cash === null ? (
                    <>
                      <p>—</p>
                      <p className="text-[11px] text-slate-500">Belum dihitung</p>
                    </>
                  ) : (
                    <p className="font-semibold tabular-nums">{formatRupiah(s.counted_cash)}</p>
                  )}
                </div>,
                <Difference key="selisih" shift={s} />,
                s.closed_at
                  ? <Badge key="status" tone="green">Ditutup</Badge>
                  : <Badge key="status" tone="blue">Berjalan</Badge>,
              ])}
            />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
              <span className="text-slate-500">{totals.shifts} shift · {closedCount} ditutup · {totals.open} berjalan</span>
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                <span>Penjualan <b className="tabular-nums">{formatRupiah(totals.total_sales)}</b></span>
                <span>Tunai <b className="tabular-nums">{formatRupiah(totals.cash_sales)}</b></span>
                <span>Masuk <b className="tabular-nums">{formatRupiah(totals.cash_in)}</b></span>
                <span>Keluar <b className="tabular-nums">{formatRupiah(totals.cash_out)}</b></span>
                <span>Refund <b className="tabular-nums">{formatRupiah(totals.refund_total)}</b></span>
                <span>
                  Selisih{' '}
                  <b className={`tabular-nums ${totals.difference < 0 ? 'text-red-600' : totals.difference > 0 ? 'text-amber-600' : ''}`}>
                    {formatRupiahSigned(totals.difference)}
                  </b>
                </span>
              </span>
            </div>
          </>
        )}
      </section>

      <section className="card overflow-hidden" aria-labelledby="cash-movements-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
          <div>
            <h3 id="cash-movements-title" className="font-bold">Mutasi Kas Shift</h3>
            <p className="text-[11px] text-slate-500">Kas masuk dan keluar manual yang dicatat selama shift.</p>
          </div>
          <span className="text-[11px] text-slate-500">{cashMovements.length} catatan</span>
        </div>
        {cashMovements.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Belum ada kas masuk atau keluar pada rentang tanggal ini.</p>
        ) : (
          <>
            <p className="px-3 pt-2 text-[11px] text-slate-500 lg:hidden">
              Geser tabel ke samping untuk melihat nominal dan shift.
            </p>
            <Table
              head={['Waktu', 'Shift', 'Jenis', 'Keterangan', 'Nominal']}
              rows={cashMovements.map((m) => [
                <div key="waktu">
                  <p className="font-semibold">{formatTimeWib(m.created_at)}</p>
                  <p className="text-[11px] text-slate-500">{formatDateWib(m.created_at)}</p>
                </div>,
                <Item key="shift" name={m.cashier_name} sub={m.outlet_name} />,
                m.type === 'in'
                  ? <Badge key="jenis" tone="green">Masuk</Badge>
                  : <Badge key="jenis" tone="red">Keluar</Badge>,
                <span key="alasan" className="block max-w-xs whitespace-normal">{m.reason}</span>,
                <span key="nominal" className={`font-semibold tabular-nums ${m.type === 'in' ? 'text-emerald-700' : 'text-red-600'}`}>
                  {m.type === 'in' ? '+' : '−'}{formatRupiah(m.amount)}
                </span>,
              ])}
            />
          </>
        )}
      </section>

      <p className="text-[11px] text-slate-500">
        Kas seharusnya = modal awal + penerimaan tunai + kas masuk − kas keluar − refund tunai shift. Selisih = kas fisik −
        kas seharusnya, dihitung hanya untuk shift yang sudah ditutup. Refund non-tunai tidak mengubah kas fisik.
      </p>
    </div>
  );
}
