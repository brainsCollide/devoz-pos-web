'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import { Badge, Icon } from '../../../components/ui';
import type { Category } from '../../../lib/dashboard-types';
import { saveCategory, setCategoryActive } from './actions';

export default function CategoryManager({ categories, onClose }: { categories: Category[]; onClose: () => void }) {
  const router = useRouter();
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!newName.trim()) {
      setError('Nama kategori wajib diisi.');
      return;
    }
    setBusy(true);
    const res = await saveCategory({ name: newName.trim() });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNewName('');
    router.refresh();
  }

  async function rename(e: React.FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!editingName.trim()) {
      setError('Nama kategori wajib diisi.');
      return;
    }
    setBusy(true);
    const res = await saveCategory({ id, name: editingName.trim() });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditingId(null);
    setEditingName('');
    router.refresh();
  }

  async function toggle(category: Category) {
    if (busy) return;
    setError('');
    setBusy(true);
    const res = await setCategoryActive(category.id, !category.active);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <Modal title="Kelola Kategori" onClose={onClose}>
      <form onSubmit={create} noValidate className="flex items-end gap-2">
        <label className="flex-1 space-y-1">
          <span className="text-xs font-semibold">Kategori baru</span>
          <input
            className="input"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={80}
            placeholder="mis. Minuman"
          />
        </label>
        <button type="submit" className="btn-primary" disabled={busy}>Tambah</button>
      </form>

      {error && (
        <p role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
      )}

      {categories.length === 0 ? (
        <p className="mt-3 rounded-md border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">
          Belum ada kategori. Tambahkan kategori agar produk bisa dikelompokkan.
        </p>
      ) : (
        <ul className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              {editingId === c.id ? (
                <form onSubmit={(e) => rename(e, c.id)} noValidate className="flex flex-1 items-center gap-1.5">
                  <label className="sr-only" htmlFor={`category-name-${c.id}`}>Nama kategori</label>
                  <input
                    id={`category-name-${c.id}`}
                    autoFocus
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    maxLength={80}
                    className="input flex-1"
                  />
                  <button type="submit" className="btn-primary" disabled={busy}>Simpan</button>
                  <button type="button" className="btn-outline" onClick={() => { setEditingId(null); setError(''); }} disabled={busy}>Batal</button>
                </form>
              ) : (
                <>
                  <span className="flex items-center gap-1.5">
                    <span className="font-semibold">{c.name}</span>
                    <Badge tone={c.active ? 'green' : 'gray'}>{c.active ? 'Aktif' : 'Nonaktif'}</Badge>
                  </span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Ubah nama ${c.name}`}
                      onClick={() => { setEditingId(c.id); setEditingName(c.name); setError(''); }}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      aria-label={c.active ? `Nonaktifkan ${c.name}` : `Aktifkan ${c.name}`}
                      onClick={() => toggle(c)}
                      disabled={busy}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Icon name={c.active ? 'delete' : 'restore'} />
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
