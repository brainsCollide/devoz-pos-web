'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { isUuid } from '../../../lib/validate';
import type { ActionResult, Category, CategoryInput, Product, ProductInput } from '../../../lib/dashboard-types';

export async function saveProduct(input: ProductInput): Promise<ActionResult<Product>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 120) return { ok: false, error: 'Nama produk wajib diisi (maks. 120 karakter).' };
  const sku = typeof input.sku === 'string' ? input.sku.trim() : '';
  if (sku.length > 40) return { ok: false, error: 'SKU maksimal 40 karakter.' };
  const categoryId = input.categoryId === undefined || input.categoryId === null || input.categoryId === '' ? null : input.categoryId;
  if (categoryId !== null && !isUuid(categoryId)) return { ok: false, error: 'Kategori tidak valid.' };
  if (typeof input.price !== 'number' || !Number.isInteger(input.price) || input.price < 0 || input.price > 1_000_000_000) {
    return { ok: false, error: 'Harga harus bilangan bulat rupiah antara 0 dan 1.000.000.000.' };
  }
  const editing = input.id !== undefined;
  if (editing && !isUuid(input.id)) return { ok: false, error: 'Produk tidak ditemukan.' };

  const body = { name, sku: sku || null, category_id: categoryId, price: input.price };
  try {
    const product = editing
      ? await ownerApi<Product>(`products/${input.id}`, { method: 'PUT', body })
      : await ownerApi<Product>('products', { method: 'POST', body });
    revalidatePath('/produk');
    return { ok: true, data: product };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setProductActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isUuid(id) || typeof active !== 'boolean') return { ok: false, error: 'Produk tidak ditemukan.' };
  try {
    await ownerApi<Product>(`products/${id}`, { method: 'PUT', body: { active } });
    revalidatePath('/produk');
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setProductGroups(productId: string, groupIds: string[]): Promise<ActionResult> {
  if (!isUuid(productId)) return { ok: false, error: 'Produk tidak ditemukan.' };
  if (!Array.isArray(groupIds) || groupIds.length > 50 || !groupIds.every(isUuid)) {
    return { ok: false, error: 'Pilihan varian & tambahan tidak valid.' };
  }
  try {
    await ownerApi(`products/${productId}/groups`, { method: 'PUT', body: { group_ids: [...new Set(groupIds)] } });
    revalidatePath('/produk');
    revalidatePath('/varian');
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function saveCategory(input: CategoryInput): Promise<ActionResult<Category>> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Data tidak valid.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 80) return { ok: false, error: 'Nama kategori wajib diisi (maks. 80 karakter).' };
  const editing = input.id !== undefined;
  if (editing && !isUuid(input.id)) return { ok: false, error: 'Kategori tidak ditemukan.' };
  try {
    const category = editing
      ? await ownerApi<Category>(`categories/${input.id}`, { method: 'PUT', body: { name } })
      : await ownerApi<Category>('categories', { method: 'POST', body: { name } });
    revalidatePath('/produk');
    return { ok: true, data: category };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function setCategoryActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isUuid(id) || typeof active !== 'boolean') return { ok: false, error: 'Kategori tidak ditemukan.' };
  try {
    await ownerApi<Category>(`categories/${id}`, { method: 'PUT', body: { active } });
    revalidatePath('/produk');
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message };
    throw e;
  }
}
