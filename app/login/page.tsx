import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getOwnerSession } from '../../lib/session';
import LoginForm from './login-form';

export const metadata: Metadata = {
  title: 'Masuk Owner · DevOz POS',
  description: 'Masuk ke dashboard owner DevOz POS untuk memantau penjualan, stok, dan laporan outlet.',
};

function safeNext(value: string | string[] | undefined) {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/login') ? v : '/';
}

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[]; expired?: string | string[] }> }) {
  const { next, expired } = await searchParams;
  const destination = safeNext(next);
  const isExpired = (Array.isArray(expired) ? expired[0] : expired) === '1';
  // sesi kedaluwarsa/dicabut: jangan langsung redirect balik ke dashboard (bisa berputar)
  if (!isExpired && await getOwnerSession()) redirect(destination);
  return <LoginForm next={destination} expired={isExpired} />;
}
