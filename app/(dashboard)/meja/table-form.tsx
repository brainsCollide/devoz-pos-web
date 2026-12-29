'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import type { DiningTable, Outlet } from '../../../lib/dashboard-types';
import { saveTable } from './actions';

const MAX_NAME = 120;
const MAX_AREA = 60;

export default function TableForm({
  table,
  outlets,
  areas,
  onClose,
}: {
  table: DiningTable | null;
  outlets: Pick<Outlet, 'id' | 'name'>[];
  areas: string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(table?.name ?? '');
  const [area, setArea] = useState(table?.area ?? '');
  const [outletId, setOutletId] = useState(table?.outlet_id ?? outlets[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!name.trim()) {
      setError('Nama meja wajib diisi.');
      return;
    }
    if (area.trim().length > MAX_AREA) {
      setError(`Nama area maks. ${MAX_AREA} karakter.`);
      return;
    }
    if (!outletId) {
      setError('Outlet wajib dipilih.');
      return;
    }
    setSaving(true);
    const res = await saveTable({ id: table?.id, name: name.trim(), area: area.trim(), outletId });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Modal title={table ? 'Ubah Meja' : 'Tambah Meja'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-semibold">Nama Meja</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME}
            autoFocus
            placeholder="mis. Meja 01"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Area</span>
          <input
            className="input"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            maxLength={MAX_AREA}
            list="table-area-options"
            placeholder="mis. Indoor AC (opsional)"
          />
          <datalist id="table-area-options">
            {areas.map((a) => <option key={a} value={a} />)}
          </datalist>
          <span className="block text-[11px] text-slate-500">Kosongkan bila meja belum masuk area tertentu.</span>
        </label>

        {outlets.length > 0 ? (
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Outlet</span>
            <select className="input" value={outletId} onChange={(e) => setOutletId(e.target.value)}>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </label>
        ) : (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Belum ada outlet. Buat outlet di halaman Pengaturan sebelum menambah meja.
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" className="btn-primary" disabled={saving || outlets.length === 0}>
            {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
