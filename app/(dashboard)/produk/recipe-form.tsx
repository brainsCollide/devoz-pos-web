'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import type { Ingredient, Product, RecipeItem, RecipeItemInput } from '../../../lib/dashboard-types';
import { saveProductRecipe } from './actions';

export default function RecipeForm({
  product,
  ingredients,
  recipe,
  onClose,
}: {
  product: Product;
  ingredients: Ingredient[];
  recipe: RecipeItem[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(recipe.map((r) => [r.ingredient_id, String(r.qty)])),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const used = new Set(recipe.map((r) => r.ingredient_id));
  const rows = ingredients.filter((i) => i.active || used.has(i.id));

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    const items: RecipeItemInput[] = [];
    for (const ing of rows) {
      const raw = (qty[ing.id] ?? '').trim();
      if (raw === '') continue;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 1) {
        setError(`Jumlah ${ing.name} harus bilangan bulat 1 atau lebih.`);
        return;
      }
      items.push({ ingredientId: ing.id, qty: value });
    }
    setSaving(true);
    const res = await saveProductRecipe(product.id, items);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Modal title={`Resep ${product.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <p className="text-xs leading-relaxed text-slate-500">
          Isi jumlah bahan per satu porsi. Stok bahan dipotong otomatis setiap menu ini terjual. Kosongkan bahan yang tidak dipakai.
        </p>

        {rows.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            Belum ada bahan untuk dipakai. Tambahkan bahan di halaman{' '}
            <Link href="/inventori" className="font-semibold text-primary underline">Inventori Bahan</Link>.
          </p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {rows.map((ing) => (
              <label key={ing.id} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold">
                    {ing.name}
                    {!ing.active && <span className="font-normal text-slate-400"> (nonaktif)</span>}
                  </span>
                  <span className="block text-[11px] text-slate-500">Stok: {ing.stock} {ing.unit}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <input
                    className="input w-20 text-right tabular-nums"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    aria-label={`Jumlah ${ing.name} (${ing.unit})`}
                    placeholder="0"
                    value={qty[ing.id] ?? ''}
                    onChange={(e) => setQty((prev) => ({ ...prev, [ing.id]: e.target.value }))}
                  />
                  <span className="w-10 text-[11px] text-slate-500">{ing.unit}</span>
                </span>
              </label>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" className="btn-primary" disabled={saving || rows.length === 0}>
            {saving ? 'Menyimpan…' : 'Simpan Resep'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
