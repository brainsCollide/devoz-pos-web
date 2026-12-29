import type { Metadata } from 'next';
import type { DiningTable, Outlet } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import TablesView from './tables-view';

export const metadata: Metadata = {
  title: 'Meja & Area · DevOz POS',
  description: 'Denah, area, dan status aktif meja.',
};

export default async function Page() {
  const [tables, outlets] = await Promise.all([
    ownerApi<DiningTable[]>('tables'),
    ownerApi<Outlet[]>('outlets'),
  ]);
  return <TablesView tables={tables} outlets={outlets} />;
}
