'use client';

import { Banknote, Building2, QrCode, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { formatRupiah } from '@/lib/format';
import { summarizeItems } from '@/lib/totals';
import type { PaymentMethod, Transaction } from '@/lib/types';
import { useApp } from './app-provider';
import { Button, Sheet, cn } from './ui';

const METHODS: { id: PaymentMethod; label: string; icon: LucideIcon; hint: string }[] = [
  { id: 'cash', label: 'Tunai', icon: Banknote, hint: 'Uang tunai diterima langsung di kasir.' },
  { id: 'qris', label: 'QRIS', icon: QrCode, hint: 'Pelanggan memindai kode QRIS, pembayaran terkonfirmasi otomatis.' },
  { id: 'transfer', label: 'Transfer', icon: Building2, hint: 'Transfer ke rekening outlet, konfirmasi setelah dana masuk.' },
];

export default function PaymentSheet({
  open,
  onClose,
  onPaid,
}: {
  open: boolean;
  onClose: () => void;
  onPaid: (transaction: Transaction) => void;
}) {
  const { cart, checkout, showToast } = useApp();
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [tendered, setTendered] = useState('');

  useEffect(() => {
    if (open) {
      setMethod('cash');
      setTendered('');
    }
  }, [open]);

  const totals = summarizeItems(cart.lines, cart.discount);
  const itemCount = cart.lines.reduce((sum, line) => sum + line.qty, 0);
  const tenderedValue = tendered ? Number(tendered) : 0;
  const change = tenderedValue - totals.total;
  const activeMethod = METHODS.find((m) => m.id === method) ?? METHODS[0];

  const suggestions = useMemo(() => {
    const candidates = [
      totals.total,
      Math.ceil(totals.total / 5000) * 5000,
      Math.ceil(totals.total / 10000) * 10000,
      Math.ceil(totals.total / 50000) * 50000,
      100000,
      150000,
      200000,
    ];
    return [...new Set(candidates)]
      .filter((value) => value >= totals.total)
      .sort((a, b) => a - b)
      .slice(0, 4);
  }, [totals.total]);

  const canPay = totals.total > 0 && cart.lines.length > 0 && (method !== 'cash' || tenderedValue >= totals.total);

  function pay() {
    try {
      const txn = checkout({ method, tendered: method === 'cash' ? tenderedValue : undefined });
      onPaid(txn);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Pembayaran gagal diproses');
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Pembayaran"
      subtitle={`${itemCount} item · ${cart.orderType === 'dine_in' ? 'Dine-in' : 'Takeaway'}`}
      footer={
        <Button full className="h-12 text-[15px]" disabled={!canPay} onClick={pay}>
          Bayar {formatRupiah(totals.total)}
        </Button>
      }
    >
      <div className="rounded-2xl bg-primary-soft p-4">
        <p className="text-xs font-medium text-slate-600">Total tagihan</p>
        <p className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-slate-900">
          {formatRupiah(totals.total)}
        </p>
        {totals.discountAmount > 0 && (
          <p className="mt-1 text-[11px] text-slate-600">
            Sudah termasuk diskon {formatRupiah(totals.discountAmount)}
          </p>
        )}
      </div>

      <p className="label mt-5">Metode pembayaran</p>
      <div className="grid grid-cols-3 gap-2">
        {METHODS.map((option) => {
          const Icon = option.icon;
          const active = method === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setMethod(option.id)}
              aria-pressed={active}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-semibold transition-colors',
                active
                  ? 'border-primary bg-primary-soft text-primary'
                  : 'border-slate-200 bg-surface text-slate-600',
              )}
            >
              <Icon size={20} />
              {option.label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">{activeMethod.hint}</p>

      {method === 'cash' ? (
        <div className="mt-5">
          <label className="label" htmlFor="cash-tendered">
            Uang diterima
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
              Rp
            </span>
            <input
              id="cash-tendered"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={tendered ? Number(tendered).toLocaleString('id-ID') : ''}
              onChange={(event) => setTendered(event.target.value.replace(/\D/g, '').slice(0, 9))}
              className="input pl-10 text-base font-bold"
            />
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {suggestions.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTendered(String(value))}
                className={cn(
                  'h-10 rounded-xl border text-xs font-semibold transition-colors',
                  tenderedValue === value
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-slate-200 bg-surface text-slate-600',
                )}
              >
                {value === totals.total ? `Uang pas · ${formatRupiah(value)}` : formatRupiah(value)}
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3">
            <span className="text-xs font-medium text-slate-600">
              {tenderedValue === 0 ? 'Kembalian' : change >= 0 ? 'Kembalian' : 'Kurang bayar'}
            </span>
            {tenderedValue === 0 ? (
              <span className="text-sm font-semibold text-slate-400">—</span>
            ) : change >= 0 ? (
              <span className="text-sm font-bold text-emerald-700">{formatRupiah(change)}</span>
            ) : (
              <span className="text-sm font-bold text-red-600">{formatRupiah(Math.abs(change))}</span>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            {method === 'qris' ? <QrCode size={20} /> : <Building2 size={20} />}
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-800">
              {method === 'qris' ? 'Pembayaran QRIS' : 'Transfer bank'}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              {method === 'qris'
                ? 'Tunjukkan kode QRIS ke pelanggan. Pada prototype ini pembayaran dianggap berhasil setelah kasir menekan tombol bayar.'
                : 'Pastikan dana transfer sudah masuk ke rekening outlet sebelum menekan tombol bayar.'}
            </p>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-500">
        <ShieldCheck size={15} className="shrink-0 text-emerald-700" />
        Total dihitung ulang di server saat sinkronisasi. Pembayaran tidak bisa melebihi sisa tagihan.
      </div>
    </Sheet>
  );
}
