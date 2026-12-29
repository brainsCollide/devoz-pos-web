'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { isUuid } from '../../../lib/validate';
import type { ActionResult, DiningTable, DiningTableInput } from '../../../lib/dashboard-types';

const MAX_NAME = 120;
const MAX_AREA = 60;

export async function saveTable(input: DiningTableInput): Promise<ActionResult<DiningTable>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > MAX_NAME) return { ok: false, error: `Nama meja wajib diisi (maks. ${MAX_NAME} karakter).` };
  const area = typeof input.area === 'string' ? input.area.trim() : '';
  if (area.length > MAX_AREA) return { ok: false, error: `Nama area maks. ${MAX_AREA} karakter.` };
  if (!isUuid(input.outletId)) return { ok: false, error: 'Outlet wajib dipilih.' };
  const editing = input.id !== undefined;
  if (editing && !isUuid(input.id)) return { ok: false, error: 'Meja tidak ditemukan.' };

  try {
    const body = { name, area, outlet_id: input.outletId };
    const table = editing
      ? await ownerApi<DiningTable>(`tables/${input.id}`, { method: 'PUT', body })
      : await ownerApi<DiningTable>('tables', { method: 'POST', body });
    revalidatePath('/meja');
    return { ok: true, data: table };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setTableActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isUuid(id) || typeof active !== 'boolean') return { ok: false, error: 'Meja tidak ditemukan.' };
  try {
    await ownerApi<DiningTable>(`tables/${id}`, { method: 'PUT', body: { active } });
    revalidatePath('/meja');
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function renameArea(from: string, to: string): Promise<ActionResult> {
  const source = typeof from === 'string' ? from.trim() : '';
  const target = typeof to === 'string' ? to.trim() : '';
  if (!source) return { ok: false, error: 'Pilih area yang ingin diubah.' };
  if (target.length < 1 || target.length > MAX_AREA) return { ok: false, error: `Nama area baru wajib diisi (maks. ${MAX_AREA} karakter).` };
  if (source === target) return { ok: false, error: 'Nama area baru sama dengan area saat ini.' };

  let targets: DiningTable[] = [];
  let updated = 0;
  try {
    const tables = await ownerApi<DiningTable[]>('tables');
    targets = tables.filter((t) => t.area === source);
    if (!targets.length) return { ok: false, error: 'Area tidak ditemukan.' };
    for (const table of targets) {
      await ownerApi<DiningTable>(`tables/${table.id}`, { method: 'PUT', body: { area: target } });
      updated += 1;
    }
    revalidatePath('/meja');
    return { ok: true, data: null };
  } catch (e) {
    if (updated) revalidatePath('/meja');
    if (e instanceof ApiError) {
      return {
        ok: false,
        error: updated ? `${e.message} (${updated} dari ${targets.length} meja sudah dipindahkan)` : e.message,
      };
    }
    throw e;
  }
}
