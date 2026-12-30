'use client';
import { useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import type { NotificationSummary } from '../lib/notifications';

export default function AppShell({ email, outlet, notifications, children }: { email: string; outlet: string; notifications: NotificationSummary; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen">
      <Sidebar open={open} onClose={() => setOpen(false)} email={email} />
      <div className="md:pl-52">
        <Header outlet={outlet} notifications={notifications} onMenu={() => setOpen(true)} />
        <main className="mx-auto max-w-7xl space-y-4 p-4">{children}</main>
      </div>
    </div>
  );
}
