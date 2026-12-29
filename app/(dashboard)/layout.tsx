import { redirect } from 'next/navigation';
import AppShell from '../../components/AppShell';
import { ApiError, ownerApi } from '../../lib/server-api';
import { getOwnerSession } from '../../lib/session';
import type { Outlet } from '../../lib/dashboard-types';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getOwnerSession();
  if (!session) redirect('/login');
  let outletName = 'Outlet';
  try {
    const outlets = await ownerApi<Outlet[]>('outlets');
    outletName = outlets[0]?.name ?? outletName;
  } catch (e) {
    // 401 sudah dialihkan ke /login oleh ownerApi; error lain cukup jatuh ke label netral
    if (!(e instanceof ApiError)) throw e;
  }
  return <AppShell email={session.email} outlet={outletName}>{children}</AppShell>;
}
