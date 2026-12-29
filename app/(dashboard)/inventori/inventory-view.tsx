'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Icon, Item, PageHeader, Stats, Table, type Tone } from '../../../components/ui';
import { downloadCsv } from '../../../lib/csv';
import type { Ingredient } from '../../../lib/dashboard-types';
import { formatStock, isLowStock, isOutOfStock } from '../../../lib/inventory';
import { setIngredientActive } from './actions';
import IngredientForm from './ingredient-form';
import StockAdjustForm from './stock-adjust-form';

const PAGE_SIZE = 10;

type Filter = 'all' | 'low' | 'out' | 'safe' | 'inactive';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Semua Bahan' },
  { id: 'low', label: 'Menipis' },
  { id: 'out', label: 'Habis' },
  { id: 'safe', label: 'Aman' },
  { id: 'inactive', label: 'Nonaktif' },
];

function statusOf(ingredient: Ingredient): { tone: Tone; label: string } {
  if (!ingredient.active) return { tone: 'gray', label: 'Nonaktif' };
  if (ingredient.stock <= 0) return { tone: 'red', label: 'Habis' };
  if (ingredient.stock <= ingredient.min_qty) return { tone: 'amber', label: 'Menipis' };
  return { tone: 'green', label: 'Aman' };
}

function matchesFilter(ingredient: Ingredient, filter: Filter) {
  switch (filter) {
    case 'all': return true;
    case 'inactive': return !ingredient.active;
    case 'out': return isOutOfStock(ingredient);
    case 'low': return ingredient.active && ingredient.stock > 0 && ingredient.stock <= ingredient.min_qty;
    case 'safe': return ingredient.active && ingredient.stock > ingredient.min_qty;
  }
}

export default function InventoryView({ ingredients }: { ingredients: Ingredient[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ ingredient: Ingredient | null } | null>(null);
  const [adjustFor, setAdjustFor] = useState<Ingredient | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const activeIngredients = ingredients.filter((i) => i.active);
  const lowCount = ingredients.filter(isLowStock).length;
  const outCount = ingredients.filter(isOutOfStock).length;
  const inactiveCount = ingredients.length - activeIngredients.length;

  const keyword = query.trim().toLowerCase();
  const filtered = ingredients.filter((i) => matchesFilter(i, filter) && (!keyword || i.name.toLowerCase().includes(keyword) || i.unit.toLowerCase().includes(keyword)));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);

  function selectFilter(id: Filter) {
    setFilter(id);
    setPage(1);
  }

  function exportCsv() {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    downloadCsv(`inventori-bahan-${date}.csv`, [
      ['Nama Bahan', 'Satuan', 'Stok', 'Stok Minimum', 'Status', 'Aktif'],
      ...ingredients.map((i) => [i.name, i.unit, formatStock(i.stock), formatStock(i.min_qty), statusOf(i).label, i.active ? 'Ya' : 'Tidak']),
    ]);
  }

  async function toggleActive(ingredient: Ingredient) {
    if (busyId) return;
    setError('');
    setBusyId(ingredient.id);
    const res = await setIngredientActive(ingredient.id, !ingredient.active);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <PageHeader title="Inventori Bahan" desc="Kelola bahan baku, stok minimum, dan penyesuaian stok.">
        <button type="button" className="btn-outline" onClick={exportCsv} disabled={ingredients.length === 0}>
          <Icon name="download" />Export CSV
        </button>
        <button type="button" className="btn-primary" onClick={() => setForm({ ingredient: null })}>
          <Icon name="add" />Tambah Bahan
        </button>
      </PageHeader>

      <Stats items={[
        { label: 'Total Bahan Aktif', value: String(activeIngredients.length), icon: 'inventory_2', note: `${ingredients.length} bahan terdaftar` },
        { label: 'Stok Menipis', value: String(lowCount), icon: 'warning', note: 'Stok ≤ batas minimum' },
        { label: 'Stok Habis', value: String(outCount), icon: 'production_quantity_limits', note: 'Perlu segera diisi' },
        { label: 'Bahan Nonaktif', value: String(inactiveCount), icon: 'visibility_off', note: inactiveCount ? 'Tidak dipakai di resep baru' : 'Semua bahan aktif' },
      ]} />

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => selectFilter(f.id)}
                className={filter === f.id ? 'btn-primary' : 'btn-outline'}
              >
                {f.label}
              </button>
            ))}
          </div>
          <label className="relative block">
            <span className="sr-only">Cari bahan</span>
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="Cari nama atau satuan..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              className="input max-w-64 pl-8"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mx-3 mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        {filtered.length === 0 ? (
          <div className="grid place-items-center gap-1 border-t border-slate-100 px-4 py-10 text-center">
            <Icon name="inventory_2" className="!text-[32px] text-slate-300" />
            <p className="font-semibold">{ingredients.length === 0 ? 'Belum ada bahan baku' : 'Tidak ada bahan yang cocok'}</p>
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">
              {ingredients.length === 0
                ? 'Tambahkan bahan pertama agar stok dan resep produk bisa dicatat.'
                : 'Ubah kata kunci pencarian atau pilih filter lain.'}
            </p>
            {ingredients.length === 0 && (
              <button type="button" className="btn-primary mt-2" onClick={() => setForm({ ingredient: null })}>
                <Icon name="add" />Tambah Bahan
              </button>
            )}
          </div>
        ) : (
          <>
            <Table
              head={['Nama Bahan', 'Stok Saat Ini', 'Stok Minimum', 'Status', 'Aksi']}
              rows={rows.map((i) => {
                const status = statusOf(i);
                return [
                  <Item key="bahan" name={i.name} sub={`Satuan: ${i.unit}`} />,
                  <span key="stok" className="tabular-nums">
                    <span className="font-semibold">{formatStock(i.stock)}</span> {i.unit}
                  </span>,
                  <span key="min" className="tabular-nums text-slate-500">{formatStock(i.min_qty)} {i.unit}</span>,
                  <Badge key="status" tone={status.tone}>{status.label}</Badge>,
                  <div key="aksi" className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Sesuaikan stok ${i.name}`}
                      title="Sesuaikan stok"
                      onClick={() => setAdjustFor(i)}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="tune" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Ubah ${i.name}`}
                      title="Ubah bahan"
                      onClick={() => setForm({ ingredient: i })}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      aria-label={i.active ? `Nonaktifkan ${i.name}` : `Aktifkan ${i.name}`}
                      title={i.active ? 'Nonaktifkan' : 'Aktifkan'}
                      onClick={() => toggleActive(i)}
                      disabled={busyId === i.id}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Icon name={i.active ? 'delete' : 'restore'} />
                    </button>
                  </div>,
                ];
              })}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500">
              <span>Menampilkan {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} dari {filtered.length} bahan</span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button>
                  <span className="px-1 tabular-nums">Hal {currentPage} / {pageCount}</span>
                  <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Berikutnya</button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {form && <IngredientForm ingredient={form.ingredient} onClose={() => setForm(null)} />}
      {adjustFor && <StockAdjustForm ingredient={adjustFor} onClose={() => setAdjustFor(null)} />}
    </>
  );
}
