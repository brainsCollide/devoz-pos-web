'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { isEmployeeRole, lastActiveOwnerError } from '../../../lib/employees';
import { isUuid } from '../../../lib/validate';
import type { ActionResult, Employee, EmployeeInput } from '../../../lib/dashboard-types';

const MAX_NAME = 120;
const PIN_RE = /^\d{4,6}$/;

export async function saveEmployee(input: EmployeeInput): Promise<ActionResult<Employee>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > MAX_NAME) return { ok: false, error: `Nama karyawan wajib diisi (maks. ${MAX_NAME} karakter).` };
  if (!isEmployeeRole(input.role)) return { ok: false, error: 'Peran tidak valid.' };
  const editing = input.id !== undefined;
  if (editing && !isUuid(input.id)) return { ok: false, error: 'Karyawan tidak ditemukan.' };

  let pin: string | undefined;
  if (input.pin !== undefined && input.pin !== '') {
    const raw = typeof input.pin === 'string' ? input.pin.trim() : '';
    if (!PIN_RE.test(raw)) return { ok: false, error: 'PIN harus 4–6 angka.' };
    pin = raw;
  } else if (!editing) {
    return { ok: false, error: 'PIN wajib diisi (4–6 angka).' };
  }

  try {
    if (editing && input.role !== 'owner') {
      const employees = await ownerApi<Employee[]>('employees');
      const error = lastActiveOwnerError(employees, input.id!, { role: input.role, active: true });
      if (error) return { ok: false, error };
    }
    const body = { name, role: input.role, ...(pin !== undefined ? { pin } : {}) };
    const employee = editing
      ? await ownerApi<Employee>(`employees/${input.id}`, { method: 'PUT', body })
      : await ownerApi<Employee>('employees', { method: 'POST', body });
    revalidatePath('/karyawan');
    return { ok: true, data: employee };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setEmployeeActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isUuid(id) || typeof active !== 'boolean') return { ok: false, error: 'Karyawan tidak ditemukan.' };
  try {
    if (!active) {
      const employees = await ownerApi<Employee[]>('employees');
      const target = employees.find((e) => e.id === id);
      if (target) {
        const error = lastActiveOwnerError(employees, id, { role: target.role, active: false });
        if (error) return { ok: false, error };
      }
    }
    await ownerApi<Employee>(`employees/${id}`, { method: 'PUT', body: { active } });
    revalidatePath('/karyawan');
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}
