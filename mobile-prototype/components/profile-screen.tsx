'use client';

import {
  Boxes,
  ChartColumn,
  ChevronRight,
  LogOut,
  Moon,
  Printer,
  Store,
  Tablet,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { initials } from '@/lib/format';
import { useApp } from './app-provider';
import { Badge, Button, ListRow, Sheet, Switch } from './ui';

export default function ProfileScreen() {
  const { user, outlet, switchOutlet, openOverlay, logout } = useApp();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [autoPrint, setAutoPrint] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  function toggleDark(next: boolean) {
    document.documentElement.classList.toggle('dark', next);
    setDark(next);
  }

  return (
    <div className="h-full overflow-y-auto pb-6">
      <header className="px-4 pt-5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Profil &amp; Pengaturan</h1>
      </header>

      <section className="mt-4 px-4">
        <div className="card flex items-center gap-3.5 p-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary-soft text-lg font-bold text-primary">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <Badge tone="blue" className="mt-1.5">
              {user.role}
            </Badge>
          </div>
        </div>
      </section>

      <section className="mt-4 px-4">
        <h2 className="px-1 text-xs font-semibold text-slate-500">Outlet aktif</h2>
        <div className="card mt-2 p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
              <Store size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900">{outlet?.name}</p>
              <p className="mt-0.5 text-xs text-slate-500">{outlet?.address}</p>
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                <Tablet size={12} />
                {outlet?.deviceName} · {outlet?.deviceCode}
              </p>
            </div>
          </div>
          <Button variant="outline" full className="mt-3.5" onClick={switchOutlet}>
            Ganti outlet
          </Button>
        </div>
      </section>

      <section className="mt-4 px-4">
        <h2 className="px-1 text-xs font-semibold text-slate-500">Kelola</h2>
        <div className="card mt-2 divide-y divide-slate-100">
          <ListRow
            icon={Boxes}
            title="Stok Bahan"
            subtitle="Stok, bahan menipis, mutasi"
            right={<ChevronRight size={18} className="text-slate-400" />}
            onClick={() => openOverlay('inventory')}
          />
          <ListRow
            icon={ChartColumn}
            title="Laporan"
            subtitle="Penjualan harian, mingguan, bulanan"
            right={<ChevronRight size={18} className="text-slate-400" />}
            onClick={() => openOverlay('reports')}
          />
        </div>
      </section>

      <section className="mt-4 px-4">
        <h2 className="px-1 text-xs font-semibold text-slate-500">Pengaturan</h2>
        <div className="card mt-2 divide-y divide-slate-100">
          <ListRow
            icon={Moon}
            title="Mode gelap"
            subtitle="Tampilan gelap untuk ruangan redup"
            right={<Switch checked={dark} onChange={toggleDark} label="Mode gelap" />}
          />
          <ListRow
            icon={Printer}
            title="Cetak struk otomatis"
            subtitle="Struk langsung dicetak setelah pembayaran"
            right={<Switch checked={autoPrint} onChange={setAutoPrint} label="Cetak struk otomatis" />}
          />
          <ListRow icon={UserRound} title="Versi aplikasi" subtitle="Prototype 0.1.0 · Referensi Flutter" />
        </div>
      </section>

      <section className="mt-4 px-4">
        <Button
          variant="outline"
          full
          className="border-red-200 text-red-600 hover:bg-red-50"
          onClick={() => setConfirmLogout(true)}
        >
          <LogOut size={17} />
          Keluar
        </Button>
      </section>

      <p className="mt-4 text-center text-[11px] text-slate-400">DevOz POS · Prototype UI/UX</p>

      <Sheet
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Keluar dari akun?"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setConfirmLogout(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                setConfirmLogout(false);
                logout();
              }}
            >
              Keluar
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Anda perlu masuk kembali untuk menggunakan kasir di perangkat ini. Pesanan yang belum dibayar tetap tersimpan
          di perangkat.
        </p>
      </Sheet>
    </div>
  );
}
