'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import type { Ingredient } from '../../../lib/dashboard-types';
import { saveIngredient } from './actions';

export default function IngredientForm({ ingredient, onClose }: { ingredient: Ingredient | null; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(ingredient?.name ?? '');
  const [unit, setUnit] = useState(ingredient?.unit ?? '');
  const [minQty, setMinQty] = useState(ingredient ? String(ingredient.min_qty) : '0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!name.trim()) {
      setError('Nama bahan wajib diisi.');
      return;
    }
    if (!unit.trim()) {
      setError('Satuan wajib diisi, mis. gram, ml, pcs.');
      return;
    }
    const minQtyValue = Number(minQty);
    if (minQty.trim() === '' || !Number.isInteger(minQtyValue) || minQtyValue < 0) {
      setError('Stok minimum harus berupa angka bulat 0 atau lebih.');
      return;
    }
    setSaving(true);
    const res = await saveIngredient({
      id: ingredient?.id,
      name: name.trim(),
      unit: unit.trim(),
      minQty: minQtyValue,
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
    <Modal title={ingredient ? 'Ubah Bahan' : 'Tambah Bahan'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-semibold">Nama Bahan</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoFocus
            placeholder="mis. Biji Kopi Arabika"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Satuan</span>
            <input
              className="input"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="mis. gram, ml, pcs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Stok Minimum</span>
            <input
              className="input"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={minQty}
              onChange={(e) => setMinQty(e.target.value)}
              placeholder="0"
            />
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">
          Bahan ditandai menipis bila stok tersisa sama dengan atau di bawah stok minimum.
        </p>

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
