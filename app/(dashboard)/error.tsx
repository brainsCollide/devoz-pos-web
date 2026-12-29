'use client';
import { Icon } from '../../components/ui';

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="card mx-auto mt-6 grid max-w-md place-items-center gap-1 p-6 text-center">
      <Icon name="cloud_off" className="!text-[32px] text-slate-400" />
      <h1 className="mt-1 text-base font-bold">Gagal memuat data</h1>
      <p className="text-xs leading-relaxed text-slate-500">
        Terjadi kendala saat mengambil data dari server. Coba lagi beberapa saat.
      </p>
      <button type="button" onClick={reset} className="btn-primary mt-3">Coba Lagi</button>
    </div>
  );
}
