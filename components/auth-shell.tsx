import { Icon } from './ui';

const FEATURES = [
  { icon: 'bar_chart', title: 'Laporan penjualan & shift', desc: 'Lihat omzet harian dan selisih kas tiap shift.' },
  { icon: 'inventory_2', title: 'Stok bahan & resep', desc: 'Pantau pemakaian bahan sebelum benar-benar habis.' },
  { icon: 'settings', title: 'Pengaturan outlet', desc: 'Atur pajak, struk, meja, dan perangkat kasir.' },
];

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-surface lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section
        aria-label="Tentang DevOz POS"
        className="relative hidden overflow-hidden bg-[#0b1220] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />

        <div className="relative flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/10">
            <Icon name="point_of_sale" className="text-white" />
          </span>
          <span className="text-base font-bold tracking-tight">DevOz POS</span>
        </div>

        <div className="relative max-w-md">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-light">
            <span aria-hidden className="h-px w-6 bg-primary-light" />
            Dashboard Owner
          </p>
          <h1 className="mt-4 text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-[44px]">
            Semua outlet Anda, dalam satu layar.
          </h1>
          <p className="mt-4 text-pretty text-sm leading-relaxed text-[#cbd5e1]">
            Pantau penjualan, stok bahan, dan selisih kas tanpa harus berdiri di belakang kasir.
          </p>

          <ul className="mt-10 space-y-5 border-t border-white/10 pt-8">
            {FEATURES.map((f) => (
              <li key={f.icon} className="flex gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-primary-light">
                  <Icon name={f.icon} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{f.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#94a3b8]">{f.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-[#7c8aa3]">© {new Date().getFullYear()} DevOz POS · Sistem kasir untuk pemilik bisnis.</p>
      </section>

      <section className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-fill text-white">
              <Icon name="point_of_sale" />
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">DevOz POS</span>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
