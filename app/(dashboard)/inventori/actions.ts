'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { isUuid } from '../../../lib/validate';
import type { ActionResult, Ingredient, IngredientInput, StockAdjustInput } from '../../../lib/dashboard-types';

const MAX_QTY = 1_000_000_000;
type SavedIngredient = Omit<Ingredient, 'stock'>;

function revalidateInventory() {
  revalidatePath('/inventori');
  // kartu Stok Menipis di Ringkasan membaca daftar bahan yang sama
  revalidatePath('/');
}

export async function saveIngredient(input: IngredientInput): Promise<ActionResult<SavedIngredient>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 120) return { ok: false, error: 'Nama bahan wajib diisi (maks. 120 karakter).' };
  const unit = typeof input.unit === 'string' ? input.unit.trim() : '';
  if (unit.length < 1 || unit.length > 40) return { ok: false, error: 'Satuan wajib diisi (maks. 40 karakter).' };
  if (typeof input.minQty !== 'number' || !Number.isInteger(input.minQty) || input.minQty < 0 || input.minQty > MAX_QTY) {
    return { ok: false, error: 'Stok minimum harus bilangan bulat antara 0 dan 1.000.000.000.' };
  }
  const editing = input.id !== undefined;
  if (editing && !isUuid(input.id)) return { ok: false, error: 'Bahan tidak ditemukan.' };

  const body = { name, unit, min_qty: input.minQty };
  try {
    const ingredient = editing
      ? await ownerApi<SavedIngredient>(`ingredients/${input.id}`, { method: 'PUT', body })
      : await ownerApi<SavedIngredient>('ingredients', { method: 'POST', body });
    revalidateInventory();
    return { ok: true, data: ingredient };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setIngredientActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isUuid(id) || typeof active !== 'boolean') return { ok: false, error: 'Bahan tidak ditemukan.' };
  try {
    await ownerApi<SavedIngredient>(`ingredients/${id}`, { method: 'PUT', body: { active } });
    revalidateInventory();
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function adjustStock(input: StockAdjustInput): Promise<ActionResult> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  if (!isUuid(input.id)) return { ok: false, error: 'Bahan tidak ditemukan.' };
  if (typeof input.qty !== 'number' || !Number.isInteger(input.qty) || input.qty === 0 || Math.abs(input.qty) > MAX_QTY) {
    return { ok: false, error: 'Jumlah harus bilangan bulat bukan nol.' };
  }
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < 1 || reason.length > 200) return { ok: false, error: 'Alasan penyesuaian wajib diisi (maks. 200 karakter).' };
  try {
    await ownerApi<{ ok: true }>(`ingredients/${input.id}/adjust`, { method: 'POST', body: { qty: input.qty, reason } });
    revalidateInventory();
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}
