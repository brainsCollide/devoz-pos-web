import type { Metadata } from 'next';
import { ApiError, ownerApi } from '../../lib/server-api';
import type { DailyReport } from './laporan/data';
import type { Ingredient } from '../../lib/dashboard-types';
import type { RecentOrder } from './ringkasan/data';
import SummaryView from './ringkasan/summary-view';

export const metadata: Metadata = {
  title: 'Ringkasan · DevOz POS',
  description: 'Performa penjualan outlet hari ini.',
};

function todayWib() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function previousDate(date: string) {
  return new Date(Date.parse(date + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
}

async function settle<T>(promise: Promise<T>): Promise<{ data: T | null; error: string | null }> {
  try {
    return { data: await promise, error: null };
  } catch (e) {
    // redirect (sesi dicabut) bukan ApiError, jadi tetap dilempar ke Next
    if (e instanceof ApiError) return { data: null, error: e.message };
    throw e;
  }
}

export default async function Page() {
  const today = todayWib();
  const yesterday = previousDate(today);
  const [daily, previous, recentOrders, ingredients] = await Promise.all([
    settle(ownerApi<DailyReport>(`reports/daily?date=${today}`)),
    settle(ownerApi<DailyReport>(`reports/daily?date=${yesterday}`)),
    settle(ownerApi<RecentOrder[]>('orders/recent?limit=5')),
    settle(ownerApi<Ingredient[]>('ingredients')),
  ]);

  return (
    <SummaryView
      today={today}
      daily={daily.data}
      dailyError={daily.error}
      previous={previous.data}
      recentOrders={recentOrders.data}
      recentError={recentOrders.error}
      ingredients={ingredients.data}
      ingredientsError={ingredients.error}
    />
  );
}
