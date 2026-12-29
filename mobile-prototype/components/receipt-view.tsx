'use client';

import { ArrowLeft, CheckCircle2, Printer } from 'lucide-react';
import { formatDateShort, formatRupiah, formatTime, methodLabel, statusLabel } from '@/lib/format';
import type { Transaction } from '@/lib/types';
import { useApp } from './app-provider';
import { Badge, Button, cn } from './ui';

function Row({ label, value, strong = false, tone }: { label: string; value: string; strong?: boolean; tone?: 'emerald' | 'red' }) {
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

export default function ReceiptView({
  transaction,
  open,
  mode,
  onClose,
}: {
  transaction: Transaction | null;
  open: boolean;
  mode: 'success' | 'view';
  onClose: () => void;
}) {
  const { outlet, showToast } = useApp();
  if (!open || !transaction) return null;

  const txn = transaction;
  const payment = txn.payments[0];
  const change = payment?.tendered ? payment.tendered - txn.total : 0;
  const discountLabel =
    txn.discount.type === 'percent' ? `Diskon (${txn.discount.value}%)` : 'Diskon';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Struk ${txn.receiptNo}`}
      className="fixed inset-0 z-[55] mx-auto flex w-full max-w-[430px] animate-slide-up flex-col bg-slate-50"
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-5">
        {mode === 'success' ? (
          <div className="flex animate-scale-in flex-col items-center pb-4 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
              <CheckCircle2 size={30} />
            </span>
            <h1 className="mt-3 text-lg font-bold tracking-tight text-slate-900">Pembayaran berhasil</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {txn.receiptNo} · {formatRupiah(txn.total)}
            </p>
          </div>
        ) : (
          <div className="mb-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup struk"
              className="grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft size={18} />
            </button>
            <h1 className="text-base font-bold text-slate-900">Struk</h1>
            <Badge tone={txn.status === 'paid' ? 'green' : txn.status === 'open' ? 'amber' : 'red'} className="ml-auto">
              {statusLabel(txn.status)}
            </Badge>
          </div>
        )}

        <article className="card p-5">
          <div className="text-center">
            <p className="text-base font-bold tracking-tight text-slate-900">{outlet?.name ?? 'DevOz'}</p>
            <p className="mx-auto mt-0.5 max-w-[260px] text-[11px] leading-4 text-slate-500">{outlet?.address}</p>
          </div>

          <div className="my-4 border-t border-dashed border-slate-200" />

          <dl className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">No. Struk</dt>
              <dd className="font-semibold text-slate-700">{txn.receiptNo}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Waktu</dt>
              <dd className="font-semibold text-slate-700">
                {formatDateShort(txn.createdAt)} · {formatTime(txn.createdAt)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Tipe</dt>
              <dd className="font-semibold text-slate-700">
                {txn.orderType === 'dine_in' ? `Dine-in${txn.table ? ` · ${txn.table}` : ''}` : 'Takeaway'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Kasir</dt>
              <dd className="font-semibold text-slate-700">{txn.cashier}</dd>
            </div>
          </dl>

          <div className="my-4 border-t border-dashed border-slate-200" />

          <ul className="space-y-2.5">
            {txn.items.map((item, index) => (
              <li key={`${item.productId}-${index}`}>
                <div className="flex justify-between gap-3 text-xs">
                  <span className="min-w-0 font-semibold text-slate-800">{item.name}</span>
                  <span className="shrink-0 font-semibold text-slate-900">{formatRupiah(item.price * item.qty)}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {item.qty} x {formatRupiah(item.price)}
                </p>
                {item.note && <p className="text-[11px] italic text-slate-500">Catatan: {item.note}</p>}
              </li>
            ))}
          </ul>

          <div className="my-4 border-t border-dashed border-slate-200" />

          <div className="space-y-1.5">
            <Row label="Subtotal" value={formatRupiah(txn.subtotal)} />
            {txn.discountAmount > 0 && (
              <Row label={discountLabel} value={`-${formatRupiah(txn.discountAmount)}`} />
            )}
            <Row label="Service (5%)" value={formatRupiah(txn.service)} />
            <Row label="PBJT (10%)" value={formatRupiah(txn.tax)} />
            {txn.rounding !== 0 && <Row label="Pembulatan" value={formatRupiah(txn.rounding)} />}
            <div className="border-t border-slate-200 pt-2">
              <Row label="Total" value={formatRupiah(txn.total)} strong />
            </div>
          </div>

          <div className="my-4 border-t border-dashed border-slate-200" />

          <div className="space-y-1.5">
            {payment ? (
              <>
                <Row
                  label={methodLabel(payment.method)}
                  value={formatRupiah(payment.tendered ?? payment.amount)}
                />
                {payment.tendered !== undefined && payment.tendered > txn.total && (
                  <Row label="Kembali" value={formatRupiah(change)} tone="emerald" />
                )}
              </>
            ) : (
              <Row label="Status pembayaran" value="Belum dibayar" tone={txn.status === 'open' ? undefined : 'red'} />
            )}
          </div>

          {txn.status === 'refunded' && (
            <p className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-[11px] font-medium text-red-700">
              Transaksi ini telah direfund. Dana dikembalikan sesuai metode pembayaran.
            </p>
          )}
          {txn.status === 'void' && (
            <p className="mt-4 rounded-xl bg-slate-100 px-3.5 py-2.5 text-[11px] font-medium text-slate-600">
              Transaksi ini dibatalkan.
            </p>
          )}

          <div className="mt-5 border-t border-dashed border-slate-200 pt-4 text-center">
            <p className="text-xs font-semibold text-slate-700">Terima kasih atas kunjungan Anda</p>
            <p className="mt-0.5 text-[11px] text-slate-400">Dicetak oleh DevOz POS · {outlet?.deviceName}</p>
          </div>
        </article>
      </div>

      <div className="safe-bottom shrink-0 border-t border-slate-200 bg-surface px-4 py-3">
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => showToast('Struk dikirim ke printer')}
          >
            <Printer size={16} />
            Cetak struk
          </Button>
          <Button className="flex-1" onClick={onClose}>
            {mode === 'success' ? 'Selesai' : 'Tutup'}
          </Button>
        </div>
      </div>
    </div>
  );
}
