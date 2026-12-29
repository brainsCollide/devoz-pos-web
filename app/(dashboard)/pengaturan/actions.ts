'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { isUuid } from '../../../lib/validate';
import type { ActionResult, DeviceToken, Outlet, OutletInput } from '../../../lib/dashboard-types';

const ROUND_OPTIONS = [1, 100, 500, 1000];

export async function saveOutlet(input: OutletInput): Promise<ActionResult<Outlet>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  if (!isUuid(input.outletId)) return { ok: false, error: 'Outlet tidak ditemukan.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 120) return { ok: false, error: 'Nama outlet wajib diisi (maks. 120 karakter).' };
  if (typeof input.servicePct !== 'number' || !Number.isFinite(input.servicePct) || input.servicePct < 0 || input.servicePct > 100) {
    return { ok: false, error: 'Biaya layanan harus antara 0 dan 100%.' };
  }
  if (typeof input.taxPct !== 'number' || !Number.isFinite(input.taxPct) || input.taxPct < 0 || input.taxPct > 10) {
    return { ok: false, error: 'PPN harus antara 0 dan 10%.' };
  }
  if (typeof input.taxInclusive !== 'boolean') return { ok: false, error: 'Data tidak valid.' };
  if (!ROUND_OPTIONS.includes(input.roundTo)) return { ok: false, error: 'Pilihan pembulatan tidak valid.' };
  const receiptFooter = typeof input.receiptFooter === 'string' ? input.receiptFooter.trim() : '';
  if (receiptFooter.length > 500) return { ok: false, error: 'Footer struk maksimal 500 karakter.' };

  try {
    const outlet = await ownerApi<Outlet>(`outlets/${input.outletId}`, {
      method: 'PUT',
      body: {
        name,
        service_bp: Math.round(input.servicePct * 100),
        tax_bp: Math.round(input.taxPct * 100),
        tax_inclusive: input.taxInclusive,
        round_to: input.roundTo,
        receipt_footer: receiptFooter,
      },
    });
    revalidatePath('/', 'layout');
    return { ok: true, data: outlet };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function createDevice(input: { outletId: string; name: string }): Promise<ActionResult<DeviceToken>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  if (!isUuid(input.outletId)) return { ok: false, error: 'Outlet tidak ditemukan.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 80) return { ok: false, error: 'Nama perangkat wajib diisi (maks. 80 karakter).' };

  try {
    const data = await ownerApi<DeviceToken>('devices', { method: 'POST', body: { outlet_id: input.outletId, name } });
    revalidatePath('/pengaturan');
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function deactivateDevice(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: 'Perangkat tidak ditemukan.' };
  try {
    await ownerApi(`devices/${id}`, { method: 'DELETE' });
    revalidatePath('/pengaturan');
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}
