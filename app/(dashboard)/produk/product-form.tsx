'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import { Icon } from '../../../components/ui';
import type { Category, ModifierGroup, Product } from '../../../lib/dashboard-types';
import { groupKindLabel, groupRuleText } from '../../../lib/modifiers';
import { saveProduct, setProductGroups } from './actions';

export default function ProductForm({
  product,
  categories,
  groups,
  selectedGroupIds,
  onClose,
}: {
  product: Product | null;
  categories: Category[];
  groups: ModifierGroup[];
  selectedGroupIds: string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [productId, setProductId] = useState<string | undefined>(product?.id);
  const [name, setName] = useState(product?.name ?? '');
  const [sku, setSku] = useState(product?.sku ?? '');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [imageUrl, setImageUrl] = useState(product?.image_url ?? '');
  const [groupIds, setGroupIds] = useState<string[]>(selectedGroupIds);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const selectable = categories.filter((c) => c.active || c.id === product?.category_id);
  const selectableGroups = groups.filter((g) => g.active || groupIds.includes(g.id));

  function toggleGroup(id: string) {
    setGroupIds((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]));
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Format gambar harus JPG, PNG, atau WEBP.');
      input.value = '';
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Ukuran gambar maksimal 4 MB.');
      input.value = '';
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/upload/product-image', { method: 'POST', body });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.url !== 'string') {
        setError(typeof data?.error === 'string' ? data.error : 'Gagal mengunggah gambar.');
        return;
      }
      setImageUrl(data.url);
    } catch {
      setError('Gagal mengunggah gambar. Periksa koneksi lalu coba lagi.');
    } finally {
      setUploading(false);
      input.value = '';
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || uploading) return;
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
      id: productId,
      name: name.trim(),
      sku: sku.trim(),
      categoryId: categoryId || null,
      price: priceValue,
      imageUrl,
    });
    if (!res.ok) {
      setSaving(false);
      setError(res.error);
      return;
    }
    // Simpan id agar percobaan ulang setelah gagal menautkan grup tidak membuat produk ganda.
    setProductId(res.data.id);
    const groupsRes = await setProductGroups(res.data.id, groupIds);
    setSaving(false);
    if (!groupsRes.ok) {
      setError(`Produk sudah tersimpan, tetapi varian & tambahan gagal disimpan: ${groupsRes.error}`);
      router.refresh();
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

        <div className="flex items-start gap-3">
          <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 text-slate-300">
            {imageUrl.trim() ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl.trim()} alt="Pratinjau gambar produk" className="h-full w-full object-cover" />
            ) : (
              <Icon name="image" className="!text-[24px]" />
            )}
          </span>
          <div className="flex-1 space-y-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Unggah Gambar (opsional)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onPickFile}
                disabled={uploading || saving}
                className="block w-full text-xs text-slate-600 file:mr-2 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary-soft file:px-2.5 file:py-1.5 file:font-semibold file:text-primary disabled:opacity-60"
              />
              <span className="block text-[11px] text-slate-500">
                {uploading ? 'Mengunggah gambar…' : 'JPG, PNG, atau WEBP maks. 4 MB. Tampil di aplikasi kasir dan daftar produk.'}
              </span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">atau tempel URL Gambar</span>
              <input
                className="input"
                type="url"
                inputMode="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                maxLength={500}
                autoComplete="off"
                placeholder="https://…"
              />
            </label>
          </div>
        </div>

        <fieldset className="space-y-1">
          <legend className="text-xs font-semibold">Varian & Tambahan</legend>
          {selectableGroups.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              Belum ada grup pilihan. Buat grup di halaman Varian & Tambahan agar produk bisa punya varian atau tambahan.
            </p>
          ) : (
            <>
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-md border border-slate-200 p-2">
                {selectableGroups.map((g) => (
                  <label key={g.id} className="flex cursor-pointer items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-3.5 w-3.5 accent-primary"
                      checked={groupIds.includes(g.id)}
                      onChange={() => toggleGroup(g.id)}
                    />
                    <span>
                      <span className="font-semibold">{g.name}</span>
                      {!g.active && <span className="text-slate-400"> (nonaktif)</span>}
                      <span className="block text-[11px] text-slate-500">{groupKindLabel(g)} · {groupRuleText(g)}</span>
                    </span>
                  </label>
                ))}
              </div>
              <span className="block text-[11px] text-slate-500">Pilihan untuk produk ini ditampilkan saat kasir menambahkan item.</span>
            </>
          )}
        </fieldset>

        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-outline" onClick={onClose} disabled={saving || uploading}>Batal</button>
          <button type="submit" className="btn-primary" disabled={saving || uploading}>{saving ? 'Menyimpan…' : uploading ? 'Mengunggah…' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  );
}
