'use client';

import dynamic from 'next/dynamic';

// Prototype hanya berjalan di klien: seluruh state memakai mock data lokal dan waktu perangkat.
const PosApp = dynamic(() => import('@/components/pos-app'), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-dvh place-items-center bg-slate-100 text-sm text-slate-500">Memuat prototype…</div>
  ),
});

export default function Page() {
  return <PosApp />;
}
