import type { Metadata } from 'next';
import ReportsView from './reports-view';

export const metadata: Metadata = {
  title: 'Laporan · DevOz POS',
  description: 'Laporan penjualan harian dan rekap shift outlet.',
};

export default function Page() {
  return <ReportsView />;
}
