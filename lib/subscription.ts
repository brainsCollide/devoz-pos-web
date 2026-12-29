import type { Q } from './db.ts';
import { need } from './error.ts';

export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
const DAY = 864e5;

export type SubscriptionState = 'active' | 'grace' | 'expired';

export type SubscriptionInfo = {
  plan: string;
  until: string;
  grace_until: string;
  grace_days: number;
  state: SubscriptionState;
  days_left: number;
};

/**
 * Masa tenggang 7 hari setelah tanggal berakhir: kasir masih bisa sinkron
 * (transaksi offline tidak hilang), tetapi lewat dari itu sinkron ditolak.
 */
export function subscriptionInfo(plan: string, until: string | Date, now: Date = new Date()): SubscriptionInfo {
  const end = new Date(until);
  const graceEnd = new Date(end.getTime() + GRACE_DAYS * DAY);
  const state: SubscriptionState = now <= end ? 'active' : now <= graceEnd ? 'grace' : 'expired';
  const left = state === 'active' ? end.getTime() - now.getTime() : state === 'grace' ? graceEnd.getTime() - now.getTime() : 0;
  return {
    plan,
    until: end.toISOString(),
    grace_until: graceEnd.toISOString(),
    grace_days: GRACE_DAYS,
    state,
    days_left: state === 'expired' ? 0 : Math.max(1, Math.ceil(left / DAY)),
  };
}

export async function loadSubscription(q: Q, tenantId: string, now: Date = new Date()): Promise<SubscriptionInfo> {
  const [row] = await q('select plan, subscription_until from tenants where id=$1', [tenantId]);
  need(row, 'tenant tidak ditemukan', 404);
  return subscriptionInfo(row.plan, row.subscription_until, now);
}
