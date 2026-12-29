'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../../components/Modal';
import { EMPLOYEE_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../../lib/employees';
import type { Employee, EmployeeRole } from '../../../lib/dashboard-types';
import { saveEmployee } from './actions';

const PIN_RE = /^\d{4,6}$/;

export default function EmployeeForm({ employee, onClose }: { employee: Employee | null; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(employee?.name ?? '');
  const [role, setRole] = useState<EmployeeRole>(employee?.role ?? 'kasir');
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!name.trim()) {
      setError('Nama karyawan wajib diisi.');
      return;
    }
    if (!employee && !pin) {
      setError('PIN wajib diisi (4–6 angka).');
      return;
    }
    if (pin && !PIN_RE.test(pin)) {
      setError('PIN harus 4–6 angka.');
      return;
    }
    setSaving(true);
    const res = await saveEmployee({
      id: employee?.id,
      name: name.trim(),
      role,
      ...(pin ? { pin } : {}),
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
    <Modal title={employee ? 'Ubah Karyawan' : 'Tambah Karyawan'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-semibold">Nama Karyawan</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoFocus
            placeholder="mis. Siti Rahmawati"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Peran</span>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as EmployeeRole)}>
            {EMPLOYEE_ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
          <span className="block text-[11px] text-slate-500">{ROLE_DESCRIPTIONS[role]}</span>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">PIN Kasir</span>
          <input
            className="input tracking-widest"
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder={employee ? 'Kosongkan jika tidak diubah' : '4–6 angka'}
          />
          <span className="block text-[11px] text-slate-500">
            {employee
              ? 'Isi hanya bila ingin mengganti PIN. PIN lama tetap dipakai jika dikosongkan.'
              : 'PIN dipakai karyawan untuk masuk ke aplikasi kasir dan disimpan dalam bentuk hash.'}
          </span>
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
