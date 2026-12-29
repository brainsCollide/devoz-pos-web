'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Icon, Item, PageHeader, Stats, Table } from '../../../components/ui';
import { EMPLOYEE_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../../lib/employees';
import type { Employee, EmployeeRole } from '../../../lib/dashboard-types';
import { setEmployeeActive } from './actions';
import EmployeeForm from './employee-form';

const PAGE_SIZE = 10;

type Filter = 'all' | 'inactive' | EmployeeRole;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Semua Peran' },
  ...EMPLOYEE_ROLES.map((role): { id: Filter; label: string } => ({ id: role, label: ROLE_LABELS[role] })),
  { id: 'inactive', label: 'Nonaktif' },
];

function matchesFilter(employee: Employee, filter: Filter) {
  if (filter === 'all') return true;
  if (filter === 'inactive') return !employee.active;
  return employee.role === filter;
}

export default function EmployeesView({ employees }: { employees: Employee[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ employee: Employee | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const activeEmployees = employees.filter((e) => e.active);
  const inactiveCount = employees.length - activeEmployees.length;
  const activeOwners = activeEmployees.filter((e) => e.role === 'owner').length;
  const activeCashiers = activeEmployees.filter((e) => e.role === 'kasir').length;
  const activeCountByRole = Object.fromEntries(
    EMPLOYEE_ROLES.map((role) => [role, activeEmployees.filter((e) => e.role === role).length]),
  ) as Record<EmployeeRole, number>;

  const keyword = query.trim().toLowerCase();
  const filtered = employees.filter(
    (e) => matchesFilter(e, filter) && (!keyword || e.name.toLowerCase().includes(keyword) || ROLE_LABELS[e.role].toLowerCase().includes(keyword)),
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);

  function selectFilter(id: Filter) {
    setFilter(id);
    setPage(1);
  }

  async function toggleActive(employee: Employee) {
    if (busyId) return;
    setError('');
    setBusyId(employee.id);
    const res = await setEmployeeActive(employee.id, !employee.active);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <PageHeader title="Karyawan" desc="Kelola staf, peran, dan PIN kasir.">
        <button type="button" className="btn-primary" onClick={() => setForm({ employee: null })}>
          <Icon name="person_add" />Tambah Karyawan
        </button>
      </PageHeader>

      <Stats items={[
        { label: 'Karyawan Aktif', value: String(activeEmployees.length), icon: 'group', note: `${employees.length} karyawan terdaftar` },
        { label: 'Owner Aktif', value: String(activeOwners), icon: 'security', note: 'Akses penuh & persetujuan void' },
        { label: 'Kasir Aktif', value: String(activeCashiers), icon: 'point_of_sale', note: 'Menggunakan PIN di aplikasi kasir' },
        { label: 'Karyawan Nonaktif', value: String(inactiveCount), icon: 'visibility_off', note: inactiveCount ? 'Tidak bisa masuk ke POS' : 'Semua karyawan aktif' },
      ]} />

      <div className="grid items-start gap-3 xl:grid-cols-3">
        <section className="card min-w-0 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => selectFilter(f.id)}
                  className={filter === f.id ? 'btn-primary' : 'btn-outline'}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <label className="relative block">
              <span className="sr-only">Cari karyawan</span>
              <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Cari nama atau peran..."
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                className="input max-w-60 pl-8"
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="mx-3 mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          )}

          {filtered.length === 0 ? (
            <div className="grid place-items-center gap-1 border-t border-slate-100 px-4 py-10 text-center">
              <Icon name="group" className="!text-[32px] text-slate-300" />
              <p className="font-semibold">{employees.length === 0 ? 'Belum ada karyawan' : 'Tidak ada karyawan yang cocok'}</p>
              <p className="max-w-sm text-xs leading-relaxed text-slate-500">
                {employees.length === 0
                  ? 'Tambahkan karyawan pertama beserta peran dan PIN kasir agar bisa masuk ke aplikasi kasir.'
                  : 'Ubah kata kunci pencarian atau pilih filter lain.'}
              </p>
              {employees.length === 0 && (
                <button type="button" className="btn-primary mt-2" onClick={() => setForm({ employee: null })}>
                  <Icon name="person_add" />Tambah Karyawan
                </button>
              )}
            </div>
          ) : (
            <>
              <Table
                head={['Karyawan', 'Peran', 'PIN', 'Status', 'Aksi']}
                rows={rows.map((e) => [
                  <Item key="nama" name={e.name} sub={`ID ${e.id.slice(0, 8).toUpperCase()}`} />,
                  <Badge key="peran" tone="blue">{ROLE_LABELS[e.role]}</Badge>,
                  <span key="pin" className="inline-flex items-center gap-1">
                    <span aria-hidden className="tracking-widest text-slate-400">••••</span>
                    <span className="sr-only">PIN tersimpan, tidak ditampilkan</span>
                  </span>,
                  <Badge key="status" tone={e.active ? 'green' : 'gray'}>{e.active ? 'Aktif' : 'Nonaktif'}</Badge>,
                  <div key="aksi" className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Ubah ${e.name}`}
                      title="Ubah karyawan"
                      onClick={() => setForm({ employee: e })}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      aria-label={e.active ? `Nonaktifkan ${e.name}` : `Aktifkan ${e.name}`}
                      title={e.active ? 'Nonaktifkan' : 'Aktifkan'}
                      onClick={() => toggleActive(e)}
                      disabled={busyId === e.id}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Icon name={e.active ? 'delete' : 'restore'} />
                    </button>
                  </div>,
                ])}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500">
                <span>Menampilkan {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} dari {filtered.length} karyawan</span>
                {pageCount > 1 && (
                  <div className="flex items-center gap-1">
                    <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button>
                    <span className="px-1 tabular-nums">Hal {currentPage} / {pageCount}</span>
                    <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Berikutnya</button>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        <section className="card p-3">
          <h2 className="font-bold">Peran &amp; Hak Akses</h2>
          <ul className="my-2 divide-y divide-slate-100">
            {EMPLOYEE_ROLES.map((role) => (
              <li key={role} className="flex items-start justify-between gap-2 py-2">
                <Item name={ROLE_LABELS[role]} sub={ROLE_DESCRIPTIONS[role]} />
                <Badge tone="blue">{activeCountByRole[role]} aktif</Badge>
              </li>
            ))}
          </ul>
          <p className="text-[11px] leading-relaxed text-slate-500">
            PIN 4–6 angka dipakai karyawan untuk masuk ke aplikasi kasir dan tidak pernah ditampilkan kembali setelah disimpan.
            Minimal satu karyawan Owner harus tetap aktif untuk menyetujui void.
          </p>
        </section>
      </div>

      {form && <EmployeeForm employee={form.employee} onClose={() => setForm(null)} />}
    </>
  );
}
