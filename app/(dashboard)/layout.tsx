import { redirect } from 'next/navigation';
import AppShell from '../../components/AppShell';
import { ApiError, ownerApi } from '../../lib/server-api';
import { getOwnerSession } from '../../lib/session';
import { buildNotifications } from '../../lib/notifications';
import type { Ingredient, Outlet } from '../../lib/dashboard-types';
import type { ReviewList } from '../../lib/reviews';

async function settle<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (e) {
    // 401 sudah dialihkan ke /login oleh ownerApi; error lain cukup dihitung kosong
    if (e instanceof ApiError) return null;
    throw e;
  }
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getOwnerSession();
  if (!session) redirect('/login');
  const [outlets, ingredients, reviews] = await Promise.all([
    settle(ownerApi<Outlet[]>('outlets')),
    settle(ownerApi<Ingredient[]>('ingredients')),
    settle(ownerApi<ReviewList>('reviews?limit=100')),
  ]);
  const outletName = outlets?.[0]?.name ?? 'Outlet';
  const notifications = buildNotifications(ingredients, reviews);
  return <AppShell email={session.email} outlet={outletName} notifications={notifications}>{children}</AppShell>;
}
