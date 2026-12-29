'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import type { ModifierGroup, ModifierGroupKind } from '../../../lib/dashboard-types';
import { groupKind } from '../../../lib/modifiers';
import { saveGroup } from './actions';

const MAX_SELECT = 20;

export default function GroupForm({ group, onClose }: { group: ModifierGroup | null; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(group?.name ?? '');
  const [kind, setKind] = useState<ModifierGroupKind>(group ? groupKind(group) : 'variant');
  const [maxSelect, setMaxSelect] = useState(group && groupKind(group) === 'addon' ? String(group.max_select) : '1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!name.trim()) {
      setError('Nama grup wajib diisi.');
      return;
    }
    const max = kind === 'addon' ? Number(maxSelect) : 1;
    if (kind === 'addon' && (maxSelect.trim() === '' || !Number.isInteger(max) || max < 1 || max > MAX_SELECT)) {
      setError(`Batas pilihan harus bilangan bulat 1–${MAX_SELECT}.`);
      return;
    }
    setSaving(true);
    const res = await saveGroup({ id: group?.id, name: name.trim(), kind, maxSelect: max });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Modal title={group ? 'Ubah Grup Pilihan' : 'Tambah Grup Pilihan'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-semibold">Nama Grup</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoFocus
            placeholder="mis. Ukuran atau Topping"
          />
        </label>

        <div role="group" aria-label="Jenis grup" className="space-y-1">
          <span className="text-xs font-semibold">Jenis</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              aria-pressed={kind === 'variant'}
              onClick={() => setKind('variant')}
              className={`${kind === 'variant' ? 'btn-primary' : 'btn-outline'} flex-1`}
            >
              Varian
            </button>
            <button
              type="button"
              aria-pressed={kind === 'addon'}
              onClick={() => setKind('addon')}
              className={`${kind === 'addon' ? 'btn-primary' : 'btn-outline'} flex-1`}
            >
              Tambahan
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {kind === 'variant'
              ? 'Varian: pelanggan wajib memilih tepat 1 pilihan. Contoh: Ukuran — Regular / Large.'
              : 'Tambahan: pelanggan boleh menambah pilihan. Contoh: Topping — Keju, Boba.'}
          </p>
        </div>

        {kind === 'addon' && (
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Maksimal pilihan per item</span>
            <input
              className="input"
              type="number"
              min={1}
              max={MAX_SELECT}
              step={1}
              inputMode="numeric"
              value={maxSelect}
              onChange={(e) => setMaxSelect(e.target.value)}
            />
            <span className="block text-[11px] text-slate-500">Batas jumlah pilihan tambahan yang bisa dipilih sekaligus.</span>
          </label>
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
