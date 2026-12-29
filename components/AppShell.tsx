'use client';
import { useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';

export default function AppShell({ email, children }: { email: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen">
      <Sidebar open={open} onClose={() => setOpen(false)} email={email} />
      <div className="md:pl-52">
        {/* Nama outlet masih data contoh; nanti ambil dari GET /api/v1/outlets */}
        <Header outlet="Cabang Sudirman" onMenu={() => setOpen(true)} />
        <main className="mx-auto max-w-7xl space-y-4 p-4">{children}</main>
      </div>
    </div>
  );
}
