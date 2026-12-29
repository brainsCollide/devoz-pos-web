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

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const destination = safeNext(next);
  if (await getOwnerSession()) redirect(destination);
  return <LoginForm next={destination} />;
}
