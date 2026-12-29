'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import { Badge, Icon } from '../../../components/ui';
import type { Modifier, ModifierGroup } from '../../../lib/dashboard-types';
import { formatRupiahSigned } from '../../../lib/format';
import { groupKindLabel, groupRuleText } from '../../../lib/modifiers';
import { saveModifier, setModifierActive } from './actions';

const MAX_NAME = 80;
const MAX_PRICE = 1_000_000_000;

function parsePrice(value: string) {
  const price = Number(value);
  return value.trim() !== '' && Number.isInteger(price) && price >= 0 && price <= MAX_PRICE ? price : null;
}

export default function ModifierManager({
  group,
  modifiers,
  onClose,
}: {
  group: ModifierGroup;
  modifiers: Modifier[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!newName.trim()) {
      setError('Nama pilihan wajib diisi.');
      return;
    }
    const price = parsePrice(newPrice);
    if (price === null) {
      setError('Harga tambahan harus bilangan bulat 0 atau lebih.');
      return;
    }
    setBusy(true);
    const res = await saveModifier({ groupId: group.id, name: newName.trim(), price });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNewName('');
    setNewPrice('');
    router.refresh();
  }

  async function update(e: React.FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!editName.trim()) {
      setError('Nama pilihan wajib diisi.');
      return;
    }
    const price = parsePrice(editPrice);
    if (price === null) {
      setError('Harga tambahan harus bilangan bulat 0 atau lebih.');
      return;
    }
    setBusy(true);
    const res = await saveModifier({ id, groupId: group.id, name: editName.trim(), price });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditingId(null);
    setEditName('');
    setEditPrice('');
    router.refresh();
  }

  async function toggle(modifier: Modifier) {
    if (busy) return;
    setError('');
    setBusy(true);
    const res = await setModifierActive(modifier.id, !modifier.active);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <Modal title={`Pilihan · ${group.name}`} onClose={onClose}>
      <p className="text-xs text-slate-500">{groupKindLabel(group)} · {groupRuleText(group)}</p>

      <form onSubmit={create} noValidate className="mt-3 flex items-end gap-2">
        <label className="min-w-0 flex-1 space-y-1">
          <span className="text-xs font-semibold">Pilihan baru</span>
          <input
            className="input"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={MAX_NAME}
            placeholder="mis. Large"
          />
        </label>
        <label className="w-24 space-y-1">
          <span className="text-xs font-semibold">Harga (Rp)</span>
          <input
            className="input"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            placeholder="0"
          />
        </label>
        <button type="submit" className="btn-primary" disabled={busy}>Tambah</button>
      </form>

      {error && (
        <p role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
      )}

      {modifiers.length === 0 ? (
        <p className="mt-3 rounded-md border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">
          Belum ada pilihan. Tambahkan minimal satu agar grup bisa dipakai di produk.
        </p>
      ) : (
        <ul className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {modifiers.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              {editingId === m.id ? (
                <form onSubmit={(e) => update(e, m.id)} noValidate className="flex flex-1 flex-wrap items-center gap-1.5">
                  <label className="sr-only" htmlFor={`modifier-name-${m.id}`}>Nama pilihan</label>
                  <input
                    id={`modifier-name-${m.id}`}
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={MAX_NAME}
                    className="input min-w-32 flex-1"
                  />
                  <label className="sr-only" htmlFor={`modifier-price-${m.id}`}>Harga tambahan (Rp)</label>
                  <input
                    id={`modifier-price-${m.id}`}
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="input w-20"
                  />
                  <button type="submit" className="btn-primary" disabled={busy}>Simpan</button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => { setEditingId(null); setError(''); }}
                    disabled={busy}
                  >
                    Batal
                  </button>
                </form>
              ) : (
                <>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold">{m.name}</span>
                    <span className="text-xs tabular-nums text-slate-500">
                      {m.price > 0 ? formatRupiahSigned(m.price) : 'Gratis'}
                    </span>
                    {!m.active && <Badge tone="gray">Nonaktif</Badge>}
                  </span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Ubah ${m.name}`}
                      onClick={() => { setEditingId(m.id); setEditName(m.name); setEditPrice(String(m.price)); setError(''); }}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      aria-label={m.active ? `Nonaktifkan ${m.name}` : `Aktifkan ${m.name}`}
                      onClick={() => toggle(m)}
                      disabled={busy}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Icon name={m.active ? 'delete' : 'restore'} />
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
