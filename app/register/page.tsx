import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getOwnerSession } from '../../lib/session';
import RegisterForm from './register-form';

export const metadata: Metadata = {
  title: 'Daftar Owner · DevOz POS',
  description: 'Buat akun owner DevOz POS untuk mulai memantau penjualan, stok bahan, dan laporan outlet Anda.',
};

export default async function Page() {
  if (await getOwnerSession()) redirect('/');
  return <RegisterForm />;
}
