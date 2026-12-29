'use client';

import { ArrowDownLeft, ArrowLeft, ArrowUpRight, CircleAlert, Info, PackageOpen } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatDayLabel, formatNumber, formatTime } from '@/lib/format';
import type { Ingredient, StockReason } from '@/lib/types';
import { useApp } from './app-provider';
import { Badge, Button, EmptyState, Segmented, Sheet, cn, type Tone } from './ui';

const REASON_LABEL: Record<StockReason, string> = {
  sale: 'Penjualan',
  purchase: 'Pembelian',
  adjust: 'Koreksi stok',
  void_return: 'Void item',
  refund_return: 'Refund',
};

type StockStatus = 'out' | 'low' | 'ok';

const STATUS_META: Record<StockStatus, { label: string; tone: Tone; bar: string }> = {
  out: { label: 'Habis', tone: 'red', bar: 'bg-red-500' },
  low: { label: 'Menipis', tone: 'amber', bar: 'bg-amber-600' },
  ok: { label: 'Aman', tone: 'green', bar: 'bg-emerald-700' },
};

function stockStatus(ingredient: Ingredient): StockStatus {
  if (ingredient.stock <= 0) return 'out';
  if (ingredient.stock <= ingredient.minStock) return 'low';
  return 'ok';
}

function stockRatio(ingredient: Ingredient) {
  return Math.min(1, Math.max(0, ingredient.stock / (ingredient.minStock * 2)));
}

export default function InventoryScreen() {
  const { outlet, ingredients, movements, closeOverlay } = useApp();
  const [tab, setTab] = useState<'stock' | 'movements'>('stock');
  const [detailId, setDetailId] = useState<string | null>(null);

  const lowItems = ingredients.filter((i) => stockStatus(i) !== 'ok');
  const outCount = ingredients.filter((i) => stockStatus(i) === 'out').length;
  const lowCount = ingredients.filter((i) => stockStatus(i) === 'low').length;

  const ingredientById = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  const sortedIngredients = useMemo(() => {
    const order: Record<StockStatus, number> = { out: 0, low: 1, ok: 2 };
    return [...ingredients].sort(
      (a, b) => order[stockStatus(a)] - order[stockStatus(b)] || stockRatio(a) - stockRatio(b),
    );
  }, [ingredients]);

  const detail = ingredients.find((i) => i.id === detailId) ?? null;
  const detailMovements = detail ? movements.filter((m) => m.ingredientId === detail.id) : [];

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-slate-200 bg-surface px-4 pb-3 pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={closeOverlay}
            aria-label="Kembali"
            className="grid h-9 w-9 -ml-1.5 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold leading-tight tracking-tight text-slate-900">Stok Bahan</h1>
            <p className="truncate text-[11px] text-slate-500">{outlet?.name}</p>
          </div>
        </div>
        <Segmented
          className="mt-3"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'stock', label: 'Stok Bahan' },
            { value: 'movements', label: 'Mutasi Stok' },
          ]}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
        {tab === 'stock' ? (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="card p-3">
                <p className="text-[11px] font-medium text-slate-500">Total bahan</p>
                <p className="mt-0.5 text-lg font-bold text-slate-900">{ingredients.length}</p>
              </div>
              <div className="card p-3">
                <p className="text-[11px] font-medium text-slate-500">Menipis</p>
                <p className="mt-0.5 text-lg font-bold text-amber-700">{lowCount}</p>
              </div>
              <div className="card p-3">
                <p className="text-[11px] font-medium text-slate-500">Habis</p>
                <p className="mt-0.5 text-lg font-bold text-red-600">{outCount}</p>
              </div>
            </div>

            {lowItems.length > 0 && (
              <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-amber-800">
                <CircleAlert size={17} className="shrink-0 text-amber-600" />
                <p className="text-xs font-medium">
                  {lowItems.length} bahan perlu segera diisi ulang sebelum stok habis.
                </p>
              </div>
            )}

            <h2 className="mt-4 px-1 text-xs font-semibold text-slate-500">Semua bahan</h2>
            <div className="card mt-2 divide-y divide-slate-100">
              {sortedIngredients.map((ingredient) => {
                const status = stockStatus(ingredient);
                const meta = STATUS_META[status];
                return (
                  <button
                    key={ingredient.id}
                    type="button"
                    onClick={() => setDetailId(ingredient.id)}
                    className="block w-full px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{ingredient.name}</p>
                        <p className="text-[11px] text-slate-500">
                          Min. {formatNumber(ingredient.minStock)} {ingredient.unit}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {formatNumber(ingredient.stock)} {ingredient.unit}
                        </span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn('h-full rounded-full', meta.bar)}
                        style={{ width: `${Math.max(3, stockRatio(ingredient) * 100)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <p className="px-1 text-xs text-slate-500">{movements.length} mutasi terakhir</p>
            <div className="card mt-2 divide-y divide-slate-100">
              {movements.map((movement) => {
                const ingredient = ingredientById.get(movement.ingredientId);
                if (!ingredient) return null;
                const incoming = movement.qty > 0;
                return (
                  <div key={movement.id} className="flex items-start gap-3 px-4 py-3">
                    <span
                      className={cn(
                        'grid h-9 w-9 shrink-0 place-items-center rounded-xl',
                        incoming ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600',
                      )}
                    >
                      {incoming ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-800">{ingredient.name}</p>
                        <p
                          className={cn(
                            'shrink-0 text-sm font-bold',
                            incoming ? 'text-emerald-700' : 'text-red-600',
                          )}
                        >
                          {incoming ? '+' : '-'}
                          {formatNumber(Math.abs(movement.qty))} {ingredient.unit}
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {REASON_LABEL[movement.reason]} · {movement.note}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatDayLabel(movement.at)} · {formatTime(movement.at)} · {movement.by}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <Sheet
        open={detail !== null}
        onClose={() => setDetailId(null)}
        title="Detail bahan"
        subtitle={detail?.name}
        footer={
          <Button full variant="outline" onClick={() => setDetailId(null)}>
            Tutup
          </Button>
        }
      >
        {detail && (
          <>
            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Stok saat ini</p>
                <Badge tone={STATUS_META[stockStatus(detail)].tone}>{STATUS_META[stockStatus(detail)].label}</Badge>
              </div>
              <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                {formatNumber(detail.stock)}{' '}
                <span className="text-sm font-semibold text-slate-500">{detail.unit}</span>
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className={cn('h-full rounded-full', STATUS_META[stockStatus(detail)].bar)}
                  style={{ width: `${Math.max(3, stockRatio(detail) * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Stok minimum {formatNumber(detail.minStock)} {detail.unit}
              </p>
            </div>

            <p className="label mt-5">Riwayat mutasi bahan ini</p>
            {detailMovements.length === 0 ? (
              <EmptyState
                icon={PackageOpen}
                title="Belum ada mutasi"
                description="Mutasi stok akan tercatat otomatis dari penjualan, pembelian, dan koreksi."
              />
            ) : (
              <div className="card divide-y divide-slate-100">
                {detailMovements.map((movement) => {
                  const incoming = movement.qty > 0;
                  return (
                    <div key={movement.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800">{REASON_LABEL[movement.reason]}</p>
                        <p className="truncate text-[11px] text-slate-500">{movement.note}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatDayLabel(movement.at)} · {formatTime(movement.at)}
                        </p>
                      </div>
                      <p className={cn('shrink-0 text-xs font-bold', incoming ? 'text-emerald-700' : 'text-red-600')}>
                        {incoming ? '+' : '-'}
                        {formatNumber(Math.abs(movement.qty))} {detail.unit}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-slate-100 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
              <Info size={16} className="mt-0.5 shrink-0 text-slate-500" />
              <p>Pembelian dan koreksi stok dilakukan melalui dashboard web. Stok berkurang otomatis dari penjualan.</p>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
