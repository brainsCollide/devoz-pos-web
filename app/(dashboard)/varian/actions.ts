'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { isUuid } from '../../../lib/validate';
import type {
  ActionResult,
  Modifier,
  ModifierGroup,
  ModifierGroupInput,
  ModifierInput,
} from '../../../lib/dashboard-types';

const MAX_NAME = 80;
const MAX_PRICE = 1_000_000_000;
const MAX_SELECT = 20;

function revalidateModifiers() {
  revalidatePath('/varian');
  revalidatePath('/produk');
}

export async function saveGroup(input: ModifierGroupInput): Promise<ActionResult<ModifierGroup>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > MAX_NAME) {
    return { ok: false, error: `Nama grup wajib diisi (maks. ${MAX_NAME} karakter).` };
  }
  if (input.kind !== 'variant' && input.kind !== 'addon') return { ok: false, error: 'Jenis grup tidak valid.' };
  let maxSelect = 1;
  if (input.kind === 'addon') {
    if (!Number.isInteger(input.maxSelect) || input.maxSelect < 1 || input.maxSelect > MAX_SELECT) {
      return { ok: false, error: `Batas pilihan harus bilangan bulat 1–${MAX_SELECT}.` };
    }
    maxSelect = input.maxSelect;
  }
  const editing = input.id !== undefined;
  if (editing && !isUuid(input.id)) return { ok: false, error: 'Grup tidak ditemukan.' };

  const body = {
    name,
    min_select: input.kind === 'variant' ? 1 : 0,
    max_select: maxSelect,
  };
  try {
    const group = editing
      ? await ownerApi<ModifierGroup>(`modifier-groups/${input.id}`, { method: 'PUT', body })
      : await ownerApi<ModifierGroup>('modifier-groups', { method: 'POST', body });
    revalidateModifiers();
    return { ok: true, data: group };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setGroupActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isUuid(id) || typeof active !== 'boolean') return { ok: false, error: 'Grup tidak ditemukan.' };
  try {
    await ownerApi<ModifierGroup>(`modifier-groups/${id}`, { method: 'PUT', body: { active } });
    revalidateModifiers();
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function saveModifier(input: ModifierInput): Promise<ActionResult<Modifier>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > MAX_NAME) {
    return { ok: false, error: `Nama pilihan wajib diisi (maks. ${MAX_NAME} karakter).` };
  }
  if (!isUuid(input.groupId)) return { ok: false, error: 'Grup tidak ditemukan.' };
  if (typeof input.price !== 'number' || !Number.isInteger(input.price) || input.price < 0 || input.price > MAX_PRICE) {
    return { ok: false, error: `Harga tambahan harus bilangan bulat rupiah 0–${MAX_PRICE}.` };
  }
  const editing = input.id !== undefined;
  if (editing && !isUuid(input.id)) return { ok: false, error: 'Pilihan tidak ditemukan.' };

  const body = { group_id: input.groupId, name, price: input.price };
  try {
    const modifier = editing
      ? await ownerApi<Modifier>(`modifiers/${input.id}`, { method: 'PUT', body })
      : await ownerApi<Modifier>('modifiers', { method: 'POST', body });
    revalidateModifiers();
    return { ok: true, data: modifier };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setModifierActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isUuid(id) || typeof active !== 'boolean') return { ok: false, error: 'Pilihan tidak ditemukan.' };
  try {
    await ownerApi<Modifier>(`modifiers/${id}`, { method: 'PUT', body: { active } });
    revalidateModifiers();
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}
