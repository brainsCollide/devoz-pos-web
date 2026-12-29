'use client';
import Link from 'next/link';
import { Badge, Icon, PageHeader, Stats, Table } from '../../../components/ui';
import { downloadCsv } from '../../../lib/csv';
import { formatRupiah } from '../../../lib/format';
import type { Ingredient } from '../../../lib/dashboard-types';
import { formatStock, isLowStock } from '../../../lib/inventory';
import { PAYMENT_METHOD_META, formatTimeWib, type DailyReport, type PaymentMethod } from '../laporan/data';
import { compareToYesterday, wibDate, wibDayMonth, type RecentOrder } from './data';

type SummaryViewProps = {
  today: string;
  daily: DailyReport | null;
  dailyError: string | null;
  previous: DailyReport | null;
  recentOrders: RecentOrder[] | null;
  recentError: string | null;
  ingredients: Ingredient[] | null;
  ingredientsError: string | null;
};

function SummaryError({ message }: { message: string }) {
  return (
    <div role="alert" className="card flex items-start gap-2 p-4 text-xs leading-relaxed text-red-700">
      <Icon name="error" className="mt-px shrink-0 text-red-600" />
      <div>
        <p className="font-semibold">Gagal memuat ringkasan</p>
        <p>{message}</p>
      </div>
    </div>
  );
}

function methodLabel(methods: string[]) {
  const [first, ...rest] = methods;
  const meta = PAYMENT_METHOD_META[first as PaymentMethod];
  if (!meta) return first ?? '-';
  const label = first === 'transfer' ? 'Transfer' : meta.label;
  return rest.length ? `${label} +${rest.length}` : label;
}

function paidTime(iso: string, today: string) {
  const time = formatTimeWib(iso);
  return wibDate(iso) === today ? time : `${wibDayMonth(iso)} ${time}`;
}

function LowStockCard({ ingredients, error }: { ingredients: Ingredient[] | null; error: string | null }) {
  const allLow = (ingredients ?? []).filter(isLowStock).sort((a, b) => a.stock - b.stock);
  const low = allLow.slice(0, 4);
  return (
    <section className="card p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">Stok Menipis</h2>
        {ingredients && allLow.length > 0 && <Badge tone="amber">{allLow.length} bahan</Badge>}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-red-700">Gagal memuat stok bahan: {error}</p>
      ) : ingredients && low.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">Semua stok bahan aman.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {low.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{i.name}</p>
                <p className="text-[11px] text-red-600">
                  Sisa {formatStock(i.stock)} {i.unit} · min. {formatStock(i.min_qty)} {i.unit}
                </p>
              </div>
              <Link href="/inventori" className="btn-outline shrink-0">Restock</Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/inventori" className="mt-1 inline-block text-xs font-semibold text-primary">Kelola inventori →</Link>
    </section>
  );
}

export default function SummaryView({
  today, daily, dailyError, previous, recentOrders, recentError, ingredients, ingredientsError,
}: SummaryViewProps) {
  const prev = previous?.summary;
  const summary = daily?.summary;
  const peak = daily?.hours.reduce<DailyReport['hours'][number] | null>(
    (best, h) => (!best || h.amount > best.amount ? h : best), null,
  );
  const maxHour = Math.max(1, ...(daily?.hours.map((h) => h.amount) ?? []));

  function onExport() {
    if (!daily) return;
    const s = daily.summary;
    downloadCsv(`ringkasan-${daily.date}.csv`, [
      ['Ringkasan', daily.date],
      ['Total Penjualan (Rp)', s.total],
      ['Transaksi', s.transactions],
      ['Rata-rata Struk (Rp)', s.avg_per_transaction],
      ['Item Terjual', s.items_sold],
      [],
      ['Jam (WIB)', 'Transaksi', 'Penjualan (Rp)'],
      ...daily.hours.map((h) => [`${String(h.hour).padStart(2, '0')}:00`, h.transactions, h.amount]),
      [],
      ['Produk', 'Qty', 'Omzet (Rp)'],
      ...daily.top_products.map((p) => [p.name, p.qty, p.amount]),
    ]);
  }

  return (
    <>
      <PageHeader title="Ringkasan" desc="Performa outlet hari ini.">
        <button type="button" className="btn-outline disabled:opacity-50" onClick={onExport} disabled={!daily}>
          <Icon name="download" />Export Laporan
        </button>
      </PageHeader>

      {summary && (
        <Stats items={[
          {
            label: 'Total Penjualan', value: formatRupiah(summary.total), icon: 'payments',
            note: prev ? compareToYesterday(summary.total, prev.total) : 'Pembanding kemarin tidak tersedia',
          },
          {
            label: 'Transaksi', value: String(summary.transactions), icon: 'receipt_long',
            note: prev ? compareToYesterday(summary.transactions, prev.transactions) : 'Pembanding kemarin tidak tersedia',
          },
          {
            label: 'Rata-rata Struk', value: formatRupiah(summary.avg_per_transaction), icon: 'query_stats',
            note: prev ? compareToYesterday(summary.avg_per_transaction, prev.avg_per_transaction) : 'Pembanding kemarin tidak tersedia',
          },
          {
            label: 'Produk Terjual', value: `${summary.items_sold} pcs`, icon: 'inventory_2',
            note: prev ? compareToYesterday(summary.items_sold, prev.items_sold) : 'Pembanding kemarin tidak tersedia',
          },
        ]} />
      )}

      <div className="grid items-start gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {dailyError ? (
            <SummaryError message={dailyError} />
          ) : daily && (
            <section className="card p-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold">Tren Penjualan per Jam</h2>
                <span className="text-[11px] text-slate-500">WIB</span>
              </div>
              {daily.hours.length === 0 ? (
                <p className="grid h-36 place-items-center text-xs text-slate-500">Belum ada penjualan hari ini.</p>
              ) : (
                <>
                  <div
                    role="img"
                    aria-label={`Grafik penjualan per jam, puncak pukul ${peak?.hour ?? 0}:00 sebesar ${formatRupiah(peak?.amount ?? 0)}`}
                    className="mt-3 flex h-36 items-end gap-1 sm:gap-1.5"
                  >
                    {daily.hours.map((h) => (
                      <div
                        key={h.hour}
                        title={`${String(h.hour).padStart(2, '0')}:00 · ${formatRupiah(h.amount)} · ${h.transactions} transaksi`}
                        className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                      >
                        <div
                          className={`w-full rounded-t ${h.hour === peak?.hour ? 'bg-primary' : 'bg-primary/25 group-hover:bg-primary/45'}`}
                          style={{ height: `${Math.max(3, Math.round((h.amount / maxHour) * 100))}%` }}
                        />
                        <span className={`whitespace-nowrap text-[10px] sm:text-[11px] ${h.hour === peak?.hour ? 'font-bold text-primary' : 'text-slate-500'}`}>
                          {String(h.hour).padStart(2, '0')}:00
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
          )}
        </div>
        <LowStockCard ingredients={ingredients} error={ingredientsError} />
      </div>

      <section className="card overflow-hidden">
        <h2 className="p-3 font-bold">Transaksi Terbaru</h2>
        {recentError ? (
          <p role="alert" className="border-t border-slate-100 p-3 text-xs text-red-700">Gagal memuat transaksi: {recentError}</p>
        ) : recentOrders && recentOrders.length > 0 ? (
          <Table
            head={['No. Struk', 'Waktu', 'Kasir', 'Item', 'Total', 'Metode', 'Status']}
            rows={recentOrders.map((o) => [
              <span key="no" className="font-semibold">{o.receipt_no}</span>,
              paidTime(o.paid_at, today),
              o.cashier_name,
              `${o.item_count} item`,
              formatRupiah(o.total),
              methodLabel(o.methods),
              <Badge key="status" tone="green">Lunas</Badge>,
            ])}
          />
        ) : recentOrders ? (
          <p className="border-t border-slate-100 p-3 text-xs text-slate-500">Belum ada transaksi lunas.</p>
        ) : null}
      </section>
    </>
  );
}
