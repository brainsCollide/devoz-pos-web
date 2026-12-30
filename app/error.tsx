'use client';
import { ErrorState } from '../components/ui';

export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      title="Halaman gagal ditampilkan"
      message="Terjadi kendala saat memuat halaman. Coba lagi beberapa saat."
      onRetry={reset}
    />
  );
}
