import { redirect } from 'next/navigation';
import AppShell from '../../components/AppShell';
import { getOwnerSession } from '../../lib/session';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getOwnerSession();
  if (!session) redirect('/login');
  return <AppShell email={session.email}>{children}</AppShell>;
}
