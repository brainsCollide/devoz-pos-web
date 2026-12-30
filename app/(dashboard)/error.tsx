'use client';
import { ErrorState } from '../../components/ui';

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      title="Gagal memuat data"
      message="Terjadi kendala saat mengambil data dari server. Coba lagi beberapa saat."
      onRetry={reset}
    />
  );
}
