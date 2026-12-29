'use client';

import Image from 'next/image';
import { ChevronRight, CircleAlert, ReceiptText, Store, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { dashboardSummary, hourlySeries, topProducts } from '@/lib/analytics';
import {
  formatDateLong,
  formatRupiah,
  formatTime,
  initials,
  methodLabel,
  statusLabel,
} from '@/lib/format';
import type { OrderStatus } from '@/lib/types';
import { useApp } from './app-provider';
import { Badge, BarChart, TrendPill, type Tone } from './ui';

const STATUS_TONE: Record<OrderStatus, Tone> = { paid: 'green', open: 'amber', refunded: 'red', void: 'gray' };

function greeting(now: Date) {
  const hour = now.getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

export default function DashboardScreen() {
  const { user, outlet, transactions, ingredients, products, setTab, openOverlay } = useApp();
  const now = new Date();

  const summary = useMemo(() => dashboardSummary(transactions, now), [transactions]);
  const hourly = useMemo(() => hourlySeries(transactions, now), [transactions]);
  const bestSellers = useMemo(() => topProducts(transactions, 5), [transactions]);
  const recent = transactions.slice(0, 5);
  const lowStock = ingredients.filter((i) => i.stock <= i.minStock);
  const maxQty = Math.max(1, ...bestSellers.map((p) => p.qty));

  return (
    <div className="h-full overflow-y-auto pb-6">
      <header className="flex items-start justify-between gap-3 px-4 pt-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{formatDateLong(now)}</p>
          <h1 className="mt-0.5 truncate text-xl font-bold tracking-tight text-slate-900">
            {greeting(now)}, {user.name.split(' ')[0]}
          </h1>
          <span className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-surface px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            <Store size={13} className="shrink-0 text-primary" />
            <span className="truncate">{outlet?.name}</span>
            <span className="text-slate-300">·</span>
            <span className="shrink-0 font-medium text-slate-500">{outlet?.deviceName}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setTab('more')}
          aria-label="Buka profil dan pengaturan"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary"
        >
          {initials(user.name)}
        </button>
      </header>

      <section className="mt-4 px-4">
        <div className="rounded-3xl bg-primary-fill p-5 text-on-primary">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-on-primary/80">Penjualan hari ini</p>
            <Wallet size={18} className="text-on-primary/70" />
          </div>
          <p className="mt-2 text-[32px] font-bold leading-tight tracking-tight">{formatRupiah(summary.revenue)}</p>
          <div className="mt-3 flex items-center gap-2">
            <TrendPill value={summary.deltaPct} onPrimary />
            <span className="text-[11px] text-on-primary/80">dibanding kemarin</span>
          </div>
        </div>
      </section>

      <section className="mt-3 grid grid-cols-2 gap-3 px-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            Transaksi
            <ReceiptText size={16} className="text-primary" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-slate-900">{summary.transactions}</p>
          <p className="text-[11px] text-slate-500">{summary.openBills} tagihan masih terbuka</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            Rata-rata
            <span className="text-[11px] font-semibold text-slate-400">/ transaksi</span>
          </div>
          <p className="mt-1.5 text-xl font-bold text-slate-900">{formatRupiah(summary.avg)}</p>
          <p className="text-[11px] text-slate-500">dari transaksi lunas</p>
        </div>
      </section>

      {lowStock.length > 0 && (
        <section className="mt-3 px-4">
          <button
            type="button"
            onClick={() => openOverlay('inventory')}
            className="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-left"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-200/60 text-amber-700">
              <CircleAlert size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-amber-800">
                {lowStock.length} bahan di bawah stok minimum
              </span>
              <span className="block truncate text-xs text-amber-700">Cek stok bahan sebelum kehabisan.</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-amber-700" />
          </button>
        </section>
      )}

      <section className="mt-4 px-4">
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Penjualan per jam</h2>
              <p className="text-xs text-slate-500">Hari ini, 08.00–21.00</p>
            </div>
            <button
              type="button"
              onClick={() => openOverlay('reports')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Laporan
            </button>
          </div>
          <BarChart data={hourly} formatValue={(v) => formatRupiah(v)} />
        </div>
      </section>

      <section className="mt-5">
        <div className="flex items-center justify-between px-4">
          <h2 className="text-sm font-bold text-slate-900">Transaksi terakhir</h2>
          <button
            type="button"
            onClick={() => setTab('transactions')}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
          >
            Lihat semua
            <ChevronRight size={14} />
          </button>
        </div>
        <div className="card mx-4 mt-2.5 divide-y divide-slate-100">
          {recent.map((txn) => (
            <button
              key={txn.id}
              type="button"
              onClick={() => setTab('transactions')}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500">
                <ReceiptText size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-800">{txn.receiptNo}</span>
                <span className="block truncate text-[11px] text-slate-500">
                  {formatTime(txn.createdAt)} · {txn.table ?? 'Takeaway'} ·{' '}
                  {txn.payments[0] ? methodLabel(txn.payments[0].method) : 'Belum bayar'}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-bold text-slate-900">{formatRupiah(txn.total)}</span>
                <Badge tone={STATUS_TONE[txn.status]} className="mt-0.5">
                  {statusLabel(txn.status)}
                </Badge>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="mt-5">
        <div className="flex items-center justify-between px-4">
          <h2 className="text-sm font-bold text-slate-900">Produk terlaris hari ini</h2>
          <button
            type="button"
            onClick={() => setTab('products')}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Semua produk
          </button>
        </div>
        <div className="card mx-4 mt-2.5 p-4">
          {bestSellers.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada penjualan hari ini.</p>
          ) : (
            <ol className="space-y-3.5">
              {bestSellers.map((item, index) => {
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
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-800">{item.name}</p>
                        <p className="shrink-0 text-xs font-bold text-slate-900">{formatRupiah(item.revenue)}</p>
                      </div>
                      <p className="text-[11px] text-slate-500">{item.qty} terjual</p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-primary-fill"
                          style={{ width: `${Math.max(8, (item.qty / maxQty) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
