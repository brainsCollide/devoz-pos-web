import type { Metadata } from 'next';
import type { Device, Outlet, Subscription } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import OutletSettings from './outlet-settings';
import SubscriptionCard from './subscription-card';

export const metadata: Metadata = {
  title: 'Pengaturan Outlet · DevOz POS',
  description: 'Kelola profil outlet, pajak, struk, perangkat kasir, dan status langganan.',
};

export default async function Page() {
  const [outlets, devices, subscription] = await Promise.all([
    ownerApi<Outlet[]>('outlets'),
    ownerApi<Device[]>('devices'),
    ownerApi<Subscription>('subscription'),
  ]);
  const outlet = outlets[0];
  if (!outlet) return <div className="card p-6 text-center text-xs text-slate-500">Outlet belum tersedia untuk akun ini.</div>;
  return (
    <div className="flex flex-col gap-3">
      <SubscriptionCard subscription={subscription} tenantName={outlet.name} />
      <OutletSettings outlet={outlet} devices={devices} />
    </div>
  );
}
