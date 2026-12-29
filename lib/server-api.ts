import { redirect } from 'next/navigation';
import { handle } from './api.ts';
import { getOwnerSession } from './session.ts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Memanggil /api/v1 dari server (RSC atau server action) memakai token owner di cookie httpOnly.
 * Validasi, otorisasi, dan RLS tetap dijalankan oleh lib/api.ts.
 */
export async function ownerApi<T = unknown>(
  path: string,
  init: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown } = {},
): Promise<T> {
  const session = await getOwnerSession();
  if (!session) redirect('/login');

  const res = await handle(
    new Request(`http://dashboard.internal/api/v1/${path}`, {
      method: init.method ?? 'GET',
      headers: {
        authorization: `Bearer ${session.token}`,
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    }),
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // token valid secara tanda tangan tetapi sudah dicabut (mis. logout-all)
    if (res.status === 401) redirect('/login?expired=1');
    const message = typeof data?.error === 'string' ? data.error : 'Terjadi kesalahan pada server.';
    throw new ApiError(res.status, message);
  }
  return data as T;
}
