import type { Metadata } from 'next';
import type { Employee } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import EmployeesView from './employees-view';

export const metadata: Metadata = {
  title: 'Karyawan · DevOz POS',
  description: 'Kelola staf, peran, dan PIN kasir.',
};

export default async function Page() {
  const employees = await ownerApi<Employee[]>('employees');
  return <EmployeesView employees={employees} />;
}
