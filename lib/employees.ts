import type { Employee, EmployeeRole } from './dashboard-types';

export const EMPLOYEE_ROLES: readonly EmployeeRole[] = ['owner', 'kasir', 'pelayan'];

export const ROLE_LABELS: Record<EmployeeRole, string> = {
  owner: 'Owner',
  kasir: 'Kasir',
  pelayan: 'Pelayan',
};

export const ROLE_DESCRIPTIONS: Record<EmployeeRole, string> = {
  owner: 'Akses penuh POS, laporan, dan pengaturan',
  kasir: 'Transaksi kasir, laci kas, dan void item',
  pelayan: 'Ambil pesanan dan kelola meja',
};

export function isEmployeeRole(value: unknown): value is EmployeeRole {
  return typeof value === 'string' && (EMPLOYEE_ROLES as readonly string[]).includes(value);
}

// Void butuh persetujuan karyawan owner yang aktif, jadi owner aktif terakhir tidak boleh dinonaktifkan atau diturunkan perannya.
export function lastActiveOwnerError(
  employees: Employee[],
  targetId: string,
  next: { role: EmployeeRole; active: boolean },
): string | null {
  const target = employees.find((e) => e.id === targetId);
  if (!target || target.role !== 'owner' || !target.active) return null;
  if (next.role === 'owner' && next.active) return null;
  const hasOtherActiveOwner = employees.some((e) => e.id !== targetId && e.role === 'owner' && e.active);
  return hasOtherActiveOwner ? null : 'Minimal satu karyawan Owner harus tetap aktif.';
}
