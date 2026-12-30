import type { Metadata } from 'next';
import type { Device, Outlet, Subscription } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import { getOwnerSession } from '../../../lib/session';
import { EmptyState } from '../../../components/ui';
import OutletSettings from './outlet-settings';
import SubscriptionCard from './subscription-card';

export const metadata: Metadata = {
  title: 'Pengaturan Outlet · DevOz POS',
  description: 'Kelola profil outlet, pajak, struk, perangkat kasir, dan status langganan.',
};

export default async function Page() {
  const [outlets, devices, subscription, session] = await Promise.all([
    ownerApi<Outlet[]>('outlets'),
    ownerApi<Device[]>('devices'),
    ownerApi<Subscription>('subscription'),
    getOwnerSession(),
  ]);
  const outlet = outlets[0];
  if (!outlet) {
    return (
      <div className="card">
        <EmptyState
          icon="storefront"
          title="Outlet belum tersedia"
          desc="Akun owner ini belum memiliki outlet. Hubungi admin agar outlet dibuatkan."
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <SubscriptionCard subscription={subscription} tenantName={outlet.name} />
      <OutletSettings outlet={outlet} devices={devices} email={session?.email ?? ''} />
    </div>
  );
}
