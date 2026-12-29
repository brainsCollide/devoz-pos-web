'use client';

import Image from 'next/image';
import { ArrowLeft, Banknote, Building2, QrCode, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildReport } from '@/lib/analytics';
import { formatCompactRupiah, formatNumber, formatRupiah } from '@/lib/format';
import type { Period, PaymentMethod } from '@/lib/types';
import { useApp } from './app-provider';
import { BarChart, Segmented, TrendPill } from './ui';

const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Hari ini' },
  { value: 'week', label: 'Minggu ini' },
  { value: 'month', label: 'Bulan ini' },
];

const METHOD_ICON: Record<PaymentMethod, LucideIcon> = { cash: Banknote, qris: QrCode, transfer: Building2 };
const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'Tunai', qris: 'QRIS', transfer: 'Transfer' };

export default function ReportsScreen() {
  const { outlet, transactions, products, categories, closeOverlay } = useApp();
  const [period, setPeriod] = useState<Period>('day');
  const [activeBar, setActiveBar] = useState<number | null>(null);
  const now = new Date();

  const report = useMemo(() => buildReport(period, transactions, products, now), [period, transactions, products]);
  const methodTotal = Math.max(1, report.byMethod.reduce((sum, row) => sum + row.amount, 0));
  const categoryTotal = Math.max(1, report.byCategory.reduce((sum, row) => sum + row.amount, 0));
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'Lainnya';

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-slate-200 bg-surface px-4 pb-3 pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={closeOverlay}
            aria-label="Kembali"
            className="-ml-1.5 grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold leading-tight tracking-tight text-slate-900">Laporan</h1>
            <p className="truncate text-[11px] text-slate-500">{outlet?.name}</p>
          </div>
        </div>
        <Segmented
          className="mt-3"
          value={period}
          onChange={(value) => {
            setPeriod(value);
            setActiveBar(null);
          }}
          options={PERIODS}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
        <section className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Total penjualan</p>
            <span className="text-[11px] text-slate-500">{report.rangeLabel}</span>
          </div>
          <p className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-slate-900">
            {formatRupiah(report.revenue)}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <TrendPill value={report.deltaPct} />
            <span className="text-[11px] text-slate-500">dibanding periode sebelumnya</span>
          </div>
        </section>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="card p-4">
            <p className="text-xs font-medium text-slate-500">Transaksi</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{formatNumber(report.transactions)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-medium text-slate-500">Rata-rata / transaksi</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{formatRupiah(report.avg)}</p>
          </div>
        </div>

        <section className="card mt-3 p-4">
          <h2 className="text-sm font-bold text-slate-900">{report.seriesCaption}</h2>
          <div className="mt-3">
            <BarChart
              data={report.series}
              formatValue={(v) => formatRupiah(v)}
              activeIndex={activeBar}
              onActiveChange={setActiveBar}
            />
          </div>
        </section>

        <section className="card mt-3 p-4">
          <h2 className="text-sm font-bold text-slate-900">Metode pembayaran</h2>
          <ul className="mt-3 space-y-3">
            {report.byMethod.map((row) => {
              const Icon = METHOD_ICON[row.method];
              const share = Math.round((row.amount / methodTotal) * 100);
              return (
                <li key={row.method}>
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">{METHOD_LABEL[row.method]}</p>
                        <p className="shrink-0 text-sm font-bold text-slate-900">{formatRupiah(row.amount)}</p>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {formatNumber(row.count)} transaksi · {share}%
                      </p>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-primary-fill" style={{ width: `${Math.max(3, share)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card mt-3 p-4">
          <h2 className="text-sm font-bold text-slate-900">Penjualan per kategori</h2>
          <ul className="mt-3 space-y-3">
            {report.byCategory.map((row) => {
              const share = Math.round((row.amount / categoryTotal) * 100);
              return (
                <li key={row.categoryId}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">{categoryName(row.categoryId)}</p>
                    <p className="shrink-0 text-xs font-bold text-slate-900">{formatRupiah(row.amount)}</p>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-primary-light" style={{ width: `${Math.max(3, share)}%` }} />
                    </div>
                    <span className="w-9 shrink-0 text-right text-[11px] font-semibold text-slate-500">{share}%</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card mt-3 p-4">
          <h2 className="text-sm font-bold text-slate-900">Produk terlaris</h2>
          {report.topProducts.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">Belum ada penjualan pada periode ini.</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {report.topProducts.map((item, index) => {
                const product = products.find((p) => p.id === item.productId);
                return (
                  <li key={item.productId} className="flex items-center gap-3">
                    <span className="w-4 shrink-0 text-xs font-bold text-slate-400">{index + 1}</span>
                    {product && (
                      <Image
                        src={product.image}
                        alt=""
                        width={40}
                        height={40}
                        className="h-10 w-10 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{item.name}</p>
                      <p className="text-[11px] text-slate-500">{formatNumber(item.qty)} terjual</p>
                    </div>
                    <p className="shrink-0 text-xs font-bold text-slate-900">{formatCompactRupiah(item.revenue)}</p>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
