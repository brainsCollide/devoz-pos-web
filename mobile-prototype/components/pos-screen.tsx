'use client';

import Image from 'next/image';
import { Armchair, ChevronRight, Plus, Search, SearchX, ShoppingBag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatRupiah } from '@/lib/format';
import { summarizeItems } from '@/lib/totals';
import type { OrderType, Transaction } from '@/lib/types';
import { useApp } from './app-provider';
import CartSheet from './cart-sheet';
import PaymentSheet from './payment-sheet';
import ReceiptView from './receipt-view';
import { EmptyState, Segmented, Sheet, cn } from './ui';

export default function PosScreen() {
  const { outlet, products, categories, cart, tables, addToCart, setOrderType, setTable } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [cartOpen, setCartOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [receipt, setReceipt] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      const matchCategory = category === 'all' || product.categoryId === category;
      const matchQuery = !q || product.name.toLowerCase().includes(q) || product.sku.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [products, query, category]);

  const qtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart.lines) map.set(line.productId, line.qty);
    return map;
  }, [cart.lines]);

  const itemCount = cart.lines.reduce((sum, line) => sum + line.qty, 0);
  const totals = summarizeItems(cart.lines, cart.discount);
  const table = tables.find((t) => t.id === cart.tableId);

  return (
    <div className="relative flex h-full flex-col">
      <div className="shrink-0 border-b border-slate-200 bg-surface px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Kasir</h1>
          <span className="truncate text-[11px] font-medium text-slate-500">{outlet?.name}</span>
        </div>

        <div className="mt-3 flex items-center gap-2">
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
              onClick={() => setTableOpen(true)}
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

        <div className="relative mt-3">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari menu atau SKU..."
            aria-label="Cari produk"
            className="input pl-10"
          />
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {[{ id: 'all', name: 'Semua' }, ...categories].map((option) => {
            const active = category === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setCategory(option.id)}
                aria-pressed={active}
                className={cn(
                  'h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                  active
                    ? 'border-primary-fill bg-primary-fill text-on-primary'
                    : 'border-slate-200 bg-surface text-slate-600',
                )}
              >
                {option.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="px-4 py-8">
            <EmptyState
              icon={SearchX}
              title="Menu tidak ditemukan"
              description="Coba kata kunci lain atau pilih kategori yang berbeda."
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 px-4 pb-24 pt-4">
            {filtered.map((product) => {
              const inCart = qtyByProduct.get(product.id) ?? 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={!product.available}
                  onClick={() => addToCart(product)}
                  className="card overflow-hidden text-left transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <div className="relative aspect-[4/3] w-full bg-slate-100">
                    <Image
                      src={product.image}
                      alt=""
                      fill
                      sizes="200px"
                      className="object-cover"
                    />
                    {!product.available && (
                      <span className="absolute inset-0 grid place-items-center bg-slate-900/60 text-xs font-bold text-slate-50">
                        Habis
                      </span>
                    )}
                    {inCart > 0 && product.available && (
                      <span className="absolute right-2 top-2 grid h-6 min-w-6 animate-scale-in place-items-center rounded-full bg-primary-fill px-1.5 text-[11px] font-bold text-on-primary">
                        {inCart}
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-2 min-h-10 text-[13px] font-semibold leading-5 text-slate-800">
                      {product.name}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{formatRupiah(product.price)}</span>
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-soft text-primary">
                        <Plus size={15} />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {itemCount > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 px-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="pointer-events-auto flex h-14 w-full animate-slide-up items-center justify-between rounded-2xl bg-primary-fill px-4 text-on-primary shadow-float"
          >
            <span className="flex items-center gap-2.5">
              <span className="relative grid h-9 w-9 place-items-center rounded-full bg-primary-hover">
                <ShoppingBag size={17} />
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-surface px-1 text-[11px] font-bold text-primary">
                  {itemCount}
                </span>
              </span>
              <span className="text-left">
                <span className="block text-[11px] text-on-primary/80">
                  {itemCount} item · {cart.orderType === 'dine_in' ? 'Dine-in' : 'Takeaway'}
                </span>
                <span className="block text-sm font-bold">{formatRupiah(totals.total)}</span>
              </span>
            </span>
            <span className="flex items-center gap-0.5 text-xs font-bold">
              Lihat keranjang
              <ChevronRight size={16} />
            </span>
          </button>
        </div>
      )}

      <CartSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onPickTable={() => {
          setCartOpen(false);
          setTableOpen(true);
        }}
        onCheckout={() => {
          setCartOpen(false);
          setPaymentOpen(true);
        }}
      />

      <PaymentSheet
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        onPaid={(txn) => {
          setPaymentOpen(false);
          setReceipt(txn);
        }}
      />

      <ReceiptView
        transaction={receipt}
        open={receipt !== null}
        mode="success"
        onClose={() => setReceipt(null)}
      />

      <Sheet
        open={tableOpen}
        onClose={() => setTableOpen(false)}
        title="Pilih meja"
        subtitle="Untuk pesanan dine-in"
      >
        {['Indoor', 'Outdoor'].map((area) => (
          <div key={area} className="mt-4 first:mt-1">
            <p className="mb-2 text-xs font-semibold text-slate-500">{area}</p>
            <div className="grid grid-cols-3 gap-2">
              {tables
                .filter((t) => t.area === area)
                .map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTable(t.id);
                      setTableOpen(false);
                    }}
                    className={cn(
                      'h-12 rounded-xl border text-sm font-semibold transition-colors',
                      cart.tableId === t.id
                        ? 'border-primary bg-primary-soft text-primary'
                        : 'border-slate-200 bg-surface text-slate-700 hover:border-slate-300',
                    )}
                  >
                    {t.name}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </Sheet>
    </div>
  );
}
