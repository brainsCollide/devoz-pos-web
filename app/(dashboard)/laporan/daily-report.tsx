import { Icon, Stats, Table } from '../../../components/ui';
import { formatRupiah, formatRupiahSigned } from '../../../lib/format';
import { PAYMENT_METHOD_META, formatTimeWib, type DailyReport } from './data';

function BreakdownRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

export default function DailyReportView({ report, date, onDateChange }: {
  report: DailyReport;
  date: string;
  onDateChange: (value: string) => void;
}) {
  const { summary } = report;
  const peak = report.hours.reduce<DailyReport['hours'][number] | null>(
    (best, h) => (!best || h.amount > best.amount ? h : best), null,
  );
  const maxHour = Math.max(1, ...report.hours.map((h) => h.amount));
  const methodTotal = Math.max(1, report.methods.reduce((sum, m) => sum + m.amount, 0));
  const maxProduct = Math.max(1, ...report.top_products.map((p) => p.amount));

  return (
    <div className="flex flex-col gap-3">
      <section className="card flex flex-wrap items-end justify-between gap-2 p-3">
        <div>
          <h2 className="font-bold">Penjualan Harian</h2>
          <p className="text-[11px] text-slate-500">Order lunas menurut waktu pembayaran terakhir (WIB), termasuk yang kemudian direfund; refund dikurangkan pada tanggal refund.</p>
        </div>
        <div className="flex items-center gap-1.5">
          <label htmlFor="report-date" className="text-xs font-semibold text-slate-600">Tanggal</label>
          <input id="report-date" type="date" value={date} onChange={(e) => onDateChange(e.target.value)} className="input w-36" />
        </div>
      </section>

      <Stats items={[
        {
          label: 'Total Penjualan', value: formatRupiah(summary.total), icon: 'payments',
          note: `${summary.transactions} transaksi lunas${summary.refund_total ? ` · refund ${formatRupiah(summary.refund_total)}` : ''}`,
        },
        { label: 'Rata-rata Struk', value: formatRupiah(summary.avg_per_transaction), icon: 'receipt_long', note: 'Per transaksi lunas' },
        { label: 'Item Terjual', value: `${summary.items_sold} pcs`, icon: 'inventory_2', note: 'Tanpa item void' },
        { label: 'Diskon', value: formatRupiah(summary.discount), icon: 'sell', note: 'Diberikan ke pelanggan' },
      ]} />

      <div className="grid items-start gap-3 lg:grid-cols-3">
        <div className="flex flex-col gap-3 lg:col-span-2">
          <section className="card p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">Penjualan per Jam</h2>
              <span className="text-[11px] text-slate-500">WIB</span>
            </div>
            {report.hours.length === 0 ? (
              <p className="grid h-40 place-items-center text-xs text-slate-500">Belum ada penjualan pada tanggal ini.</p>
            ) : (
              <>
                <div
                  role="img"
                  aria-label={`Grafik penjualan per jam, puncak pukul ${peak?.hour ?? 0}:00 sebesar ${formatRupiah(peak?.amount ?? 0)}`}
                  className="mt-3 flex h-40 items-end gap-1.5"
                >
                  {report.hours.map((h) => (
                    <div
                      key={h.hour}
                      title={`${String(h.hour).padStart(2, '0')}:00 · ${formatRupiah(h.amount)} · ${h.transactions} transaksi`}
                      className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <div
                        className={`w-full rounded-t ${h.hour === peak?.hour ? 'bg-primary' : 'bg-primary/25 group-hover:bg-primary/45'}`}
                        style={{ height: `${Math.max(3, Math.round((h.amount / maxHour) * 100))}%` }}
                      />
                      <span className={`text-[11px] ${h.hour === peak?.hour ? 'font-bold text-primary' : 'text-slate-500'}`}>
                        {String(h.hour).padStart(2, '0')}
                      </span>
                    </div>
                  ))}
                </div>
                {peak && (
                  <p className="mt-2 text-xs text-slate-500">
                    Puncak pukul {String(peak.hour).padStart(2, '0')}:00 dengan {formatRupiah(peak.amount)} dari {peak.transactions} transaksi.
                  </p>
                )}
              </>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between gap-2 p-3">
              <h2 className="font-bold">Produk Terlaris</h2>
              <span className="text-[11px] text-slate-500">Berdasarkan omzet</span>
            </div>
            {report.top_products.length === 0 ? (
              <p className="border-t border-slate-100 p-3 text-xs text-slate-500">Belum ada produk terjual pada tanggal ini.</p>
            ) : (
              <Table
                head={['Produk', 'Terjual', 'Omzet']}
                rows={report.top_products.map((p) => [
                  <div key="produk">
                    <p className="font-semibold">{p.name}</p>
                    <div aria-hidden className="mt-1 h-1 w-28 overflow-hidden rounded-full bg-slate-100 lg:w-40">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((p.amount / maxProduct) * 100)}%` }} />
                    </div>
                  </div>,
                  `${p.qty} pcs`,
                  formatRupiah(p.amount),
                ])}
              />
            )}
          </section>
        </div>

        <div className="flex flex-col gap-3">
          <section className="card p-3">
            <h2 className="font-bold">Rincian Penjualan</h2>
            <dl className="mt-2 divide-y divide-slate-100 text-xs">
              <BreakdownRow label="Subtotal" value={formatRupiah(summary.subtotal)} />
              <BreakdownRow label="Diskon" value={summary.discount ? `-${formatRupiah(summary.discount)}` : formatRupiah(0)} />
              <BreakdownRow label="Service charge" value={formatRupiah(summary.service)} />
              <BreakdownRow label="Pajak" value={formatRupiah(summary.tax)} />
              <BreakdownRow label="Pembulatan" value={formatRupiahSigned(summary.rounding)} />
              <BreakdownRow label="Total Penjualan Kotor" value={formatRupiah(summary.gross_total)} />
              <BreakdownRow label="Refund Tanggal Ini" value={summary.refund_total ? `-${formatRupiah(summary.refund_total)}` : formatRupiah(0)} />
            </dl>
            <div className="mt-2 flex items-center justify-between border-t-2 border-dashed border-slate-200 pt-2">
              <span className="text-xs font-bold">Total Penjualan Bersih</span>
              <span className="text-base font-bold tabular-nums text-primary">{formatRupiah(summary.total)}</span>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Subtotal − diskon + service + pajak + pembulatan = total kotor, lalu dikurangi refund pada tanggal ini. Tarif mengikuti pengaturan outlet.</p>
          </section>

          <section className="card p-3">
            <h2 className="font-bold">Metode Pembayaran</h2>
            {report.methods.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">Belum ada pembayaran pada tanggal ini.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-3">
                {report.methods.map((m) => {
                  const meta = PAYMENT_METHOD_META[m.method];
                  const share = Math.round((m.amount / methodTotal) * 100);
                  return (
                    <li key={m.method}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Icon name={meta.icon} className="text-primary" />{meta.label}
                        </span>
                        <span className="font-bold tabular-nums">{formatRupiah(m.amount)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                        </div>
                        <span className="w-24 whitespace-nowrap text-right text-[11px] text-slate-500">{m.count} trx · {share}%</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {report.refunds.length > 0 && (
        <section className="card overflow-hidden" aria-labelledby="daily-refunds-title">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
            <div>
              <h2 id="daily-refunds-title" className="font-bold">Refund pada Tanggal Ini</h2>
              <p className="text-[11px] text-slate-500">Order lunas yang dikembalikan dananya; nominalnya dikurangkan dari total penjualan tanggal ini.</p>
            </div>
            <span className="text-[11px] text-slate-500">{report.refunds.length} refund</span>
          </div>
          <Table
            head={['Waktu', 'Struk', 'Metode', 'Alasan', 'Kasir', 'Disetujui', 'Nominal']}
            rows={report.refunds.map((r) => {
              const meta = PAYMENT_METHOD_META[r.method];
              return [
                <div key="waktu">
                  <p className="font-semibold">{formatTimeWib(r.created_at)}</p>
                </div>,
                r.receipt_no,
                <span key="metode" className="flex items-center gap-1.5">
                  <Icon name={meta.icon} className="text-primary" />{meta.label}
                </span>,
                <span key="alasan" className="block max-w-xs whitespace-normal">{r.reason}</span>,
                r.employee_name,
                r.approved_by_name,
                <span key="nominal" className="font-semibold tabular-nums text-red-600">−{formatRupiah(r.amount)}</span>,
              ];
            })}
          />
        </section>
      )}
    </div>
  );
}
