'use client';

import Image from 'next/image';
import { Armchair, ArrowRight, Minus, PencilLine, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatRupiah } from '@/lib/format';
import { summarizeItems } from '@/lib/totals';
import type { CartLine, Discount, OrderType } from '@/lib/types';
import { useApp } from './app-provider';
import { Button, EmptyState, Segmented, Sheet, cn } from './ui';

const DISCOUNT_OPTIONS: { key: string; label: string; discount: Discount }[] = [
  { key: 'none', label: 'Tanpa', discount: { type: 'none', value: 0 } },
  { key: '5', label: '5%', discount: { type: 'percent', value: 5 } },
  { key: '10', label: '10%', discount: { type: 'percent', value: 10 } },
  { key: '20', label: '20%', discount: { type: 'percent', value: 20 } },
  { key: 'nominal', label: 'Nominal', discount: { type: 'nominal', value: 0 } },
];

function SummaryRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex items-center justify-between', strong ? 'text-sm font-bold text-slate-900' : 'text-xs text-slate-600')}>
      <span>{label}</span>
      <span className={strong ? '' : 'font-medium text-slate-800'}>{value}</span>
    </div>
  );
}

export default function CartSheet({
  open,
  onClose,
  onCheckout,
  onPickTable,
}: {
  open: boolean;
  onClose: () => void;
  onCheckout: () => void;
  onPickTable: () => void;
}) {
  const { cart, tables, setQty, setNote, removeLine, setOrderType, setDiscount } = useApp();
  const [noteTarget, setNoteTarget] = useState<CartLine | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const totals = summarizeItems(cart.lines, cart.discount);
  const itemCount = cart.lines.reduce((sum, line) => sum + line.qty, 0);
  const table = tables.find((t) => t.id === cart.tableId);
  const activeDiscountKey =
    cart.discount.type === 'none' ? 'none' : cart.discount.type === 'nominal' ? 'nominal' : String(cart.discount.value);

  function startEditNote(line: CartLine) {
    setNoteTarget(line);
    setNoteDraft(line.note);
  }

  function saveNote() {
    if (!noteTarget) return;
    setNote(noteTarget.productId, noteDraft.trim().slice(0, 120));
    setNoteTarget(null);
  }

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        tall
        title="Pesanan"
        subtitle={
          cart.lines.length
            ? `${itemCount} item · ${cart.orderType === 'dine_in' ? `Dine-in${table ? ` · ${table.name}` : ''}` : 'Takeaway'}`
            : 'Belum ada item'
        }
        footer={
          <Button full className="h-12 text-[15px]" disabled={cart.lines.length === 0} onClick={onCheckout}>
            Lanjut bayar · {formatRupiah(totals.total)}
            <ArrowRight size={18} />
          </Button>
        }
      >
        <div className="flex items-center gap-2">
          <Segmented
            className="flex-1"
            value={cart.orderType}
            onChange={(value) => setOrderType(value as OrderType)}
            options={[
              { value: 'dine_in', label: 'Dine-in' },
              { value: 'takeaway', label: 'Takeaway' },
            ]}
          />
          {cart.orderType === 'dine_in' && (
            <button
              type="button"
              onClick={onPickTable}
              className={cn(
                'flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold',
                table ? 'border-primary bg-primary-soft text-primary' : 'border-slate-200 bg-surface text-slate-600',
              )}
            >
              <Armchair size={16} />
              {table ? table.name : 'Pilih meja'}
            </button>
          )}
        </div>

        {cart.lines.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              icon={Armchair}
              title="Keranjang masih kosong"
              description="Pilih menu di layar kasir untuk menambahkan item ke pesanan."
            />
          </div>
        ) : (
          <>
            <ul className="mt-3 divide-y divide-slate-100">
              {cart.lines.map((line) => (
                <li key={line.productId} className="py-3.5">
                  <div className="flex items-start gap-3">
                    <Image
                      src={line.image}
                      alt=""
                      width={48}
                      height={48}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold leading-5 text-slate-800">{line.name}</p>
                        <button
                          type="button"
                          onClick={() => removeLine(line.productId)}
                          aria-label={`Hapus ${line.name}`}
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500">{formatRupiah(line.price)}</p>

                      <button
                        type="button"
                        onClick={() => startEditNote(line)}
                        className="mt-1.5 inline-flex max-w-full items-center gap-1.5 text-left text-[11px] font-medium text-slate-500 hover:text-primary"
                      >
                        <PencilLine size={12} className="shrink-0" />
                        <span className="truncate">{line.note ? `Catatan: ${line.note}` : 'Tambah catatan'}</span>
                      </button>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex h-8 items-center rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setQty(line.productId, line.qty - 1)}
                            aria-label={`Kurangi ${line.name}`}
                            className="grid h-8 w-8 place-items-center rounded-l-lg text-slate-600 hover:bg-slate-100"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-8 text-center text-sm font-bold text-slate-900" aria-live="polite">
                            {line.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQty(line.productId, line.qty + 1)}
                            aria-label={`Tambah ${line.name}`}
                            className="grid h-8 w-8 place-items-center rounded-r-lg text-slate-600 hover:bg-slate-100"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        <p className="text-sm font-bold text-slate-900">{formatRupiah(line.price * line.qty)}</p>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-4">
              <p className="label">Diskon</p>
              <div className="grid grid-cols-5 gap-1.5">
                {DISCOUNT_OPTIONS.map((option) => {
                  const active = activeDiscountKey === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() =>
                        setDiscount(
                          option.key === 'nominal'
                            ? { type: 'nominal', value: cart.discount.type === 'nominal' ? cart.discount.value : 0 }
                            : option.discount,
                        )
                      }
                      className={cn(
                        'h-9 rounded-lg border text-xs font-semibold transition-colors',
                        active
                          ? 'border-primary bg-primary-soft text-primary'
                          : 'border-slate-200 bg-surface text-slate-600',
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {cart.discount.type === 'nominal' && (
                <div className="mt-2.5">
                  <label className="label" htmlFor="discount-nominal">
                    Nominal diskon (Rp)
                  </label>
                  <input
                    id="discount-nominal"
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={cart.discount.value ? cart.discount.value.toLocaleString('id-ID') : ''}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, '').slice(0, 9);
                      setDiscount({ type: 'nominal', value: digits ? Number(digits) : 0 });
                    }}
                    className="input h-10"
                  />
                </div>
              )}
            </div>

            <div className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 p-4">
              <SummaryRow label="Subtotal" value={formatRupiah(totals.subtotal)} />
              {totals.discountAmount > 0 && (
                <SummaryRow label="Diskon" value={`-${formatRupiah(totals.discountAmount)}`} />
              )}
              <SummaryRow label="Service (5%)" value={formatRupiah(totals.service)} />
              <SummaryRow label="PBJT (10%)" value={formatRupiah(totals.tax)} />
              {totals.rounding !== 0 && <SummaryRow label="Pembulatan" value={formatRupiah(totals.rounding)} />}
              <div className="border-t border-dashed border-slate-200 pt-2">
                <SummaryRow label="Total" value={formatRupiah(totals.total)} strong />
              </div>
            </div>
          </>
        )}
      </Sheet>

      <Sheet
        open={noteTarget !== null}
        onClose={() => setNoteTarget(null)}
        title="Catatan item"
        subtitle={noteTarget?.name}
        footer={
          <Button full onClick={saveNote}>
            Simpan catatan
          </Button>
        }
      >
        <label className="label" htmlFor="item-note">
          Catatan untuk dapur (opsional)
        </label>
        <textarea
          id="item-note"
          value={noteDraft}
          onChange={(event) => setNoteDraft(event.target.value)}
          maxLength={120}
          rows={3}
          placeholder="Contoh: tanpa gula, sambal terpisah"
          className="w-full rounded-xl border border-slate-200 bg-surface px-3.5 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary-soft"
        />
        <p className="mt-1.5 text-xs text-slate-500">{noteDraft.length}/120 karakter</p>
      </Sheet>
    </>
  );
}
