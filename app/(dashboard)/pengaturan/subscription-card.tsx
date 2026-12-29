import { Badge, Icon, type Tone } from '../../../components/ui';
import type { Subscription, SubscriptionState } from '../../../lib/dashboard-types';

const STATE_META: Record<SubscriptionState, { label: string; tone: Tone; icon: string }> = {
  active: { label: 'Aktif', tone: 'green', icon: 'verified' },
  grace: { label: 'Masa tenggang', tone: 'amber', icon: 'hourglass_bottom' },
  expired: { label: 'Kedaluwarsa', tone: 'red', icon: 'block' },
};

const PLAN_LABEL: Record<string, string> = {
  kasir: 'Paket Kasir',
};

function formatTanggal(iso: string) {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long' }).format(new Date(iso));
}

function Keterangan({ subscription }: { subscription: Subscription }) {
  if (subscription.state === 'active') {
    return (
      <>
        Berlaku sampai <b>{formatTanggal(subscription.until)}</b>. Setelah itu masih ada masa tenggang{' '}
        {subscription.grace_days} hari (sampai {formatTanggal(subscription.grace_until)}) sebelum sinkronisasi kasir dihentikan.
      </>
    );
  }
  if (subscription.state === 'grace') {
    return (
      <>
        Langganan sudah lewat {formatTanggal(subscription.until)}, tetapi kasir masih bisa berjualan dan sinkron selama masa
        tenggang. Tersisa <b>{subscription.days_left} hari</b> sampai {formatTanggal(subscription.grace_until)}.
      </>
    );
  }
  return (
    <>
      Masa tenggang berakhir {formatTanggal(subscription.grace_until)}. Sinkronisasi dari perangkat kasir ditolak sampai
      langganan diperpanjang; transaksi yang sudah tercatat offline tetap tersimpan di perangkat dan akan terkirim setelah aktif kembali.
    </>
  );
}

export default function SubscriptionCard({ subscription, tenantName }: { subscription: Subscription; tenantName: string }) {
  const meta = STATE_META[subscription.state];
  return (
    <section className="card p-3" aria-labelledby="subscription-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Icon name={meta.icon} className={`mt-0.5 ${subscription.state === 'expired' ? 'text-red-600' : subscription.state === 'grace' ? 'text-amber-600' : 'text-primary'}`} />
          <div>
            <h2 id="subscription-title" className="font-bold">Langganan {tenantName}</h2>
            <p className="text-[11px] text-slate-500">
              {PLAN_LABEL[subscription.plan] ?? subscription.plan}
              {subscription.state === 'active' && ` · sisa ${subscription.days_left} hari`}
            </p>
          </div>
        </div>
        <Badge tone={meta.tone}>{meta.label}</Badge>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        <Keterangan subscription={subscription} />
      </p>
    </section>
  );
}
