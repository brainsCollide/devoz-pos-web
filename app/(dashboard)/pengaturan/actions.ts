'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { EMAIL_COOKIE, SESSION_COOKIE, sessionCookieOptions } from '../../../lib/session';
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

export async function changePassword(input: { currentPassword: string; newPassword: string }): Promise<ActionResult> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const currentPassword = typeof input.currentPassword === 'string' ? input.currentPassword : '';
  const newPassword = typeof input.newPassword === 'string' ? input.newPassword : '';
  if (!currentPassword) return { ok: false, error: 'Password saat ini wajib diisi.' };
  if (currentPassword.length > 200) return { ok: false, error: 'Password saat ini tidak valid.' };
  if (newPassword.length < 8) return { ok: false, error: 'Password baru minimal 8 karakter.' };
  if (newPassword.length > 200) return { ok: false, error: 'Password baru maksimal 200 karakter.' };
  if (newPassword === currentPassword) return { ok: false, error: 'Password baru harus berbeda dari password saat ini.' };
  try {
    const data = await ownerApi<{ token: string }>('auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    // API menaikkan token_version; token baru menjaga sesi ini tetap masuk, sesi lain langsung dicabut
    const store = await cookies();
    store.set(SESSION_COOKIE, data.token, sessionCookieOptions());
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function logoutAll(): Promise<ActionResult> {
  try {
    await ownerApi('auth/logout-all', { method: 'POST' });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    return { ok: false, error: e.message };
  }
  const store = await cookies();
  const opts = { ...sessionCookieOptions(), maxAge: 0 };
  store.set(SESSION_COOKIE, '', opts);
  store.set(EMAIL_COOKIE, '', opts);
  redirect('/login');
}
