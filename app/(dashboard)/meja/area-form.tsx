'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import type { AreaSummary } from '../../../lib/tables';
import { renameArea } from './actions';

const MAX_AREA = 60;

export default function AreaForm({ areas, onClose }: { areas: AreaSummary[]; onClose: () => void }) {
  const named = areas.filter((a) => a.area);
  const router = useRouter();
  const [from, setFrom] = useState(named[0]?.area ?? '');
  const [to, setTo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const selected = named.find((a) => a.area === from);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!from) {
      setError('Pilih area yang ingin diubah.');
      return;
    }
    if (!to.trim()) {
      setError('Nama area baru wajib diisi.');
      return;
    }
    if (to.trim().length > MAX_AREA) {
      setError(`Nama area baru maks. ${MAX_AREA} karakter.`);
      return;
    }
    if (to.trim() === from) {
      setError('Nama area baru sama dengan area saat ini.');
      return;
    }
    setSaving(true);
    const res = await renameArea(from, to.trim());
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Modal title="Kelola Area" onClose={onClose}>
      {named.length === 0 ? (
        <>
          <p className="text-xs leading-relaxed text-slate-600">
            Belum ada area bernama. Isi kolom <span className="font-semibold">Area</span> saat menambah atau mengubah meja
            untuk mulai mengelompokkan meja.
          </p>
          <div className="mt-3 flex justify-end border-t border-slate-200 pt-3">
            <button type="button" className="btn-outline" onClick={onClose}>Tutup</button>
          </div>
        </>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Area Saat Ini</span>
            <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
              {named.map((a) => (
                <option key={a.area} value={a.area}>{a.label} ({a.total} meja)</option>
              ))}
            </select>
            {selected && (
              <span className="block text-[11px] text-slate-500">{selected.active} dari {selected.total} meja aktif.</span>
            )}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold">Nama Area Baru</span>
            <input
              className="input"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              maxLength={MAX_AREA}
              autoFocus
              placeholder="mis. Indoor Non-AC"
            />
            <span className="block text-[11px] text-slate-500">
              Semua meja di area ini dipindahkan ke nama baru. Bila nama baru sudah ada, area digabung.
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>Batal</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Memindahkan…' : 'Simpan Area'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
