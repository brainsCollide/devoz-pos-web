'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import type { Ingredient } from '../../../lib/dashboard-types';
import { formatStock } from '../../../lib/inventory';
import { adjustStock } from './actions';

export default function StockAdjustForm({ ingredient, onClose }: { ingredient: Ingredient; onClose: () => void }) {
  const router = useRouter();
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const amountValue = Number(amount);
  const amountValid = amount.trim() !== '' && Number.isInteger(amountValue) && amountValue > 0;
  const signedQty = amountValid ? (direction === 'in' ? amountValue : -amountValue) : 0;
  const nextStock = ingredient.stock + signedQty;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!amountValid) {
      setError('Jumlah harus berupa angka bulat lebih dari 0.');
      return;
    }
    if (!reason.trim()) {
      setError('Alasan penyesuaian wajib diisi.');
      return;
    }
    setSaving(true);
    const res = await adjustStock({ id: ingredient.id, qty: signedQty, reason: reason.trim() });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Modal title={`Sesuaikan Stok · ${ingredient.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Stok saat ini: <span className="font-semibold text-slate-800 tabular-nums">{formatStock(ingredient.stock)} {ingredient.unit}</span>
        </div>

        <div role="group" aria-label="Jenis penyesuaian" className="flex gap-1.5">
          <button
            type="button"
            aria-pressed={direction === 'in'}
            onClick={() => setDirection('in')}
            className={direction === 'in' ? 'btn-primary' : 'btn-outline'}
          >
            Tambah Stok
          </button>
          <button
            type="button"
            aria-pressed={direction === 'out'}
            onClick={() => setDirection('out')}
            className={direction === 'out' ? 'btn-primary' : 'btn-outline'}
          >
            Kurangi Stok
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Jumlah ({ingredient.unit})</span>
          <input
            className="input"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
            placeholder="0"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Alasan</span>
          <input
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            list="stock-adjust-reasons"
            autoComplete="off"
            placeholder="mis. Pembelian supplier"
          />
          <datalist id="stock-adjust-reasons">
            <option value="Pembelian supplier" />
            <option value="Stok opname" />
            <option value="Pemakaian harian" />
            <option value="Barang rusak atau tumpah" />
          </datalist>
        </label>

        {amountValid && (
          <p className="text-xs text-slate-600">
            Stok setelah penyesuaian:{' '}
            <span className="font-semibold text-slate-800 tabular-nums">{formatStock(nextStock)} {ingredient.unit}</span>
          </p>
        )}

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
