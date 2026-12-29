import type { Metadata } from 'next';
import type { Device, Outlet } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import OutletSettings from './outlet-settings';

export const metadata: Metadata = {
  title: 'Pengaturan Outlet · DevOz POS',
  description: 'Kelola profil outlet, pajak, struk, dan perangkat kasir.',
};

export default async function Page() {
  const [outlets, devices] = await Promise.all([
    ownerApi<Outlet[]>('outlets'),
    ownerApi<Device[]>('devices'),
  ]);
  const outlet = outlets[0];
  if (!outlet) return <div className="card p-6 text-center text-xs text-slate-500">Outlet belum tersedia untuk akun ini.</div>;
  return <OutletSettings outlet={outlet} devices={devices} />;
}
