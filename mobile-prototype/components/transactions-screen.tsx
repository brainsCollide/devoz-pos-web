'use client';

import { ReceiptText, Search, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatDateShort,
  formatDayLabel,
  formatRupiah,
  formatTime,
  methodLabel,
  statusLabel,
} from '@/lib/format';
import type { OrderStatus, Transaction } from '@/lib/types';
import { useApp } from './app-provider';
import ReceiptView from './receipt-view';
import { Badge, Button, EmptyState, Sheet, cn, type Tone } from './ui';

const STATUS_TONE: Record<OrderStatus, Tone> = { paid: 'green', open: 'amber', refunded: 'red', void: 'gray' };

const FILTERS: { value: 'all' | OrderStatus; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'paid', label: 'Lunas' },
  { value: 'open', label: 'Terbuka' },
  { value: 'refunded', label: 'Refund' },
];

function DetailRow({ label, value, strong = false, tone }: { label: string; value: string; strong?: boolean; tone?: 'emerald' | 'red' }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cn(strong ? 'text-sm font-bold text-slate-900' : 'text-xs text-slate-600')}>{label}</span>
      <span
        className={cn(
          strong ? 'text-sm font-bold text-slate-900' : 'text-xs font-semibold text-slate-800',
          tone === 'emerald' && 'text-emerald-700',
          tone === 'red' && 'text-red-600',
        )}
      >
        {value}
      </span>
    </div>
  );
}

export default function TransactionsScreen() {
  const { transactions, outlet } = useApp();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | OrderStatus>('all');
  const [detail, setDetail] = useState<Transaction | null>(null);
  const [receipt, setReceipt] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((txn) => {
      const matchStatus = status === 'all' || txn.status === status;
      const matchQuery =
        !q ||
        txn.receiptNo.toLowerCase().includes(q) ||
        txn.items.some((item) => item.name.toLowerCase().includes(q));
      return matchStatus && matchQuery;
    });
  }, [transactions, query, status]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const txn of filtered) {
      const key = formatDayLabel(txn.createdAt);
      const rows = map.get(key) ?? [];
      rows.push(txn);
      map.set(key, rows);
    }
    return [...map.entries()];
  }, [filtered]);

  const paidTotal = filtered.filter((txn) => txn.status === 'paid').reduce((sum, txn) => sum + txn.total, 0);

  const detailPayment = detail?.payments[0];
  const detailChange = detailPayment?.tendered ? detailPayment.tendered - (detail?.total ?? 0) : 0;

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-slate-200 bg-surface px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Transaksi</h1>
          <span className="truncate text-[11px] font-medium text-slate-500">{outlet?.name}</span>
        </div>

        <div className="relative mt-3">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari no. struk atau menu..."
            aria-label="Cari transaksi"
            className="input pl-10"
          />
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {FILTERS.map((filter) => {
            const active = status === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                onClick={() => setStatus(filter.value)}
                aria-pressed={active}
                className={cn(
                  'h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                  active
                    ? 'border-primary-fill bg-primary-fill text-on-primary'
                    : 'border-slate-200 bg-surface text-slate-600',
                )}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
        <p className="text-xs text-slate-500">
          {filtered.length} transaksi ditampilkan · {formatRupiah(paidTotal)} lunas
        </p>

        {filtered.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={SearchX}
              title="Tidak ada transaksi"
              description="Ubah kata kunci pencarian atau filter status untuk melihat transaksi lain."
            />
          </div>
        ) : (
          groups.map(([label, rows]) => (
            <section key={label} className="mt-4 first:mt-3">
              <h2 className="px-1 text-xs font-semibold text-slate-500">{label}</h2>
              <div className="card mt-2 divide-y divide-slate-100">
                {rows.map((txn) => (
                  <button
                    key={txn.id}
                    type="button"
                    onClick={() => setDetail(txn)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500">
                      <ReceiptText size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-800">{txn.receiptNo}</span>
                      <span className="block truncate text-[11px] text-slate-500">
                        {formatTime(txn.createdAt)} · {txn.orderType === 'dine_in' ? txn.table ?? 'Dine-in' : 'Takeaway'} ·{' '}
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
          ))
        )}
      </div>

      <Sheet
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Detail transaksi"
        subtitle={detail?.receiptNo}
        footer={
          detail && (
            <Button full className="h-12" onClick={() => setReceipt(detail)}>
              <ReceiptText size={17} />
              Lihat struk
            </Button>
          )
        }
      >
        {detail && (
          <>
            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Total transaksi</p>
                <Badge tone={STATUS_TONE[detail.status]}>{statusLabel(detail.status)}</Badge>
              </div>
              <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{formatRupiah(detail.total)}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                <div>
                  <dt className="text-slate-500">Waktu</dt>
                  <dd className="font-semibold text-slate-700">
                    {formatDateShort(detail.createdAt)} · {formatTime(detail.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Tipe pesanan</dt>
                  <dd className="font-semibold text-slate-700">
                    {detail.orderType === 'dine_in' ? `Dine-in${detail.table ? ` · ${detail.table}` : ''}` : 'Takeaway'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Kasir</dt>
                  <dd className="font-semibold text-slate-700">{detail.cashier}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Outlet</dt>
                  <dd className="truncate font-semibold text-slate-700">{outlet?.name}</dd>
                </div>
              </dl>
            </div>

            <p className="label mt-5">Item pesanan</p>
            <ul className="divide-y divide-slate-100">
              {detail.items.map((item, index) => (
                <li key={`${item.productId}-${index}`} className="py-2.5">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="font-semibold text-slate-800">{item.name}</span>
                    <span className="shrink-0 font-semibold text-slate-900">
                      {formatRupiah(item.price * item.qty)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {item.qty} x {formatRupiah(item.price)}
                  </p>
                  {item.note && <p className="text-[11px] italic text-slate-500">Catatan: {item.note}</p>}
                </li>
              ))}
            </ul>

            <p className="label mt-4">Rincian pembayaran</p>
            <div className="space-y-1.5 rounded-2xl border border-slate-200 p-4">
              <DetailRow label="Subtotal" value={formatRupiah(detail.subtotal)} />
              {detail.discountAmount > 0 && (
                <DetailRow
                  label={detail.discount.type === 'percent' ? `Diskon (${detail.discount.value}%)` : 'Diskon'}
                  value={`-${formatRupiah(detail.discountAmount)}`}
                />
              )}
              <DetailRow label="Service (5%)" value={formatRupiah(detail.service)} />
              <DetailRow label="PBJT (10%)" value={formatRupiah(detail.tax)} />
              {detail.rounding !== 0 && <DetailRow label="Pembulatan" value={formatRupiah(detail.rounding)} />}
              <div className="border-t border-dashed border-slate-200 pt-2">
                <DetailRow label="Total" value={formatRupiah(detail.total)} strong />
              </div>
            </div>

            <p className="label mt-4">Pembayaran</p>
            {detailPayment ? (
              <div className="space-y-1.5 rounded-2xl border border-slate-200 p-4">
                <DetailRow
                  label={`${methodLabel(detailPayment.method)}${detailPayment.tendered !== undefined ? ' diterima' : ''}`}
                  value={formatRupiah(detailPayment.tendered ?? detailPayment.amount)}
                />
                {detailPayment.tendered !== undefined && detailChange > 0 && (
                  <DetailRow label="Kembalian" value={formatRupiah(detailChange)} tone="emerald" />
                )}
                {detail.status === 'refunded' && (
                  <p className="mt-1 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
                    Dana transaksi ini sudah dikembalikan ke pelanggan.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                Tagihan ini belum dibayar. Selesaikan pembayaran dari layar kasir.
              </div>
            )}
          </>
        )}
      </Sheet>

      <ReceiptView transaction={receipt} open={receipt !== null} mode="view" onClose={() => setReceipt(null)} />
    </div>
  );
}
