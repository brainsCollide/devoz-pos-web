import type { Metadata } from 'next';
import type { Outlet } from '../../../lib/dashboard-types';
import { ApiError, ownerApi } from '../../../lib/server-api';
import { UUID_RE } from '../../../lib/validate';
import type { AdjustmentsReport, DailyReport, ShiftReport } from './data';
import ReportsView, { type ReportTab } from './reports-view';

export const metadata: Metadata = {
  title: 'Laporan · DevOz POS',
  description: 'Laporan penjualan harian dan rekap shift outlet.',
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function validDate(value: string | string[] | undefined) {
  const v = first(value);
  if (typeof v !== 'string' || !DATE_RE.test(v)) return null;
  const date = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v ? v : null;
}

function todayWib() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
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

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const today = todayWib();
  const tabParam = first(sp.tab);
  const tab: ReportTab = tabParam === 'shift' ? 'shift' : tabParam === 'penyesuaian' ? 'penyesuaian' : 'harian';
  const date = validDate(sp.date) ?? today;
  const from = validDate(sp.from) ?? today;
  const to = validDate(sp.to) ?? today;
  const outletParam = first(sp.outlet);
  const outletId = typeof outletParam === 'string' && UUID_RE.test(outletParam) ? outletParam : null;
  const query = outletId ? `&outlet_id=${outletId}` : '';

  const [outlets, daily, shifts, adjustments] = await Promise.all([
    settle(ownerApi<Outlet[]>('outlets')),
    settle(ownerApi<DailyReport>(`reports/daily?date=${date}${query}`)),
    settle(ownerApi<ShiftReport>(`reports/shifts?from=${from}&to=${to}${query}`)),
    settle(ownerApi<AdjustmentsReport>(`reports/adjustments?from=${from}&to=${to}${query}`)),
  ]);

  return (
    <ReportsView
      tab={tab}
      date={date}
      from={from}
      to={to}
      outletId={outletId}
      outlets={(outlets.data ?? []).map((o) => ({ id: o.id, name: o.name }))}
      daily={daily.data}
      dailyError={daily.error}
      shifts={shifts.data}
      shiftsError={shifts.error}
      adjustments={adjustments.data}
      adjustmentsError={adjustments.error}
    />
  );
}
