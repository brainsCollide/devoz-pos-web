'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import type { Category, Product } from '../../../lib/dashboard-types';
import { saveProduct } from './actions';

export default function ProductForm({
  product,
  categories,
  onClose,
}: {
  product: Product | null;
  categories: Category[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(product?.name ?? '');
  const [sku, setSku] = useState(product?.sku ?? '');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectable = categories.filter((c) => c.active || c.id === product?.category_id);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!name.trim()) {
      setError('Nama produk wajib diisi.');
      return;
    }
    const priceValue = Number(price);
    if (price.trim() === '' || !Number.isInteger(priceValue) || priceValue < 0) {
      setError('Harga harus berupa angka bulat 0 atau lebih.');
      return;
    }
    setSaving(true);
    const res = await saveProduct({
      id: product?.id,
      name: name.trim(),
      sku: sku.trim(),
      categoryId: categoryId || null,
      price: priceValue,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Modal title={product ? 'Ubah Produk' : 'Tambah Produk'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-semibold">Nama Produk</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoFocus
            placeholder="mis. Kopi Susu Gula Aren"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-semibold">SKU</span>
            <input
              className="input"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="Opsional"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Harga (Rp)</span>
            <input
              className="input"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Kategori</span>
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Tanpa kategori</option>
            {selectable.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{!c.active && ' (nonaktif)'}</option>
            ))}
          </select>
          <span className="block text-[11px] text-slate-500">SKU harus unik per outlet. Kosongkan jika belum ada.</span>
        </label>

        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  );
}
