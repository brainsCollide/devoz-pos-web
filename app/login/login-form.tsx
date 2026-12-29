'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../../components/ui';

const FEATURES = [
  { icon: 'bar_chart', title: 'Laporan penjualan & shift', desc: 'Lihat omzet harian dan selisih kas tiap shift.' },
  { icon: 'inventory_2', title: 'Stok bahan & resep', desc: 'Pantau pemakaian bahan sebelum benar-benar habis.' },
  { icon: 'settings', title: 'Pengaturan outlet', desc: 'Atur pajak, struk, meja, dan perangkat kasir.' },
];

const REQUEST_FAILED = 'Tidak dapat terhubung ke server. Coba lagi beberapa saat.';

function errorMessage(status: number, serverMessage?: string) {
  if (status === 401) return 'Email atau password salah.';
  if (status === 429) return 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.';
  if (status === 400 || status === 403) return serverMessage || 'Permintaan tidak valid.';
  return REQUEST_FAILED;
}

export default function LoginForm({ next, expired = false }: { next: string; expired?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    if (!email.trim() || !password) {
      setError('Email dan password wajib diisi.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({})) as { error?: unknown };
      if (!res.ok) {
        setError(errorMessage(res.status, typeof data.error === 'string' ? data.error : undefined));
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError(REQUEST_FAILED);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section
        aria-label="Tentang DevOz POS"
        className="relative hidden overflow-hidden bg-slate-900 px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16"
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
          <p className="mt-4 text-pretty text-sm leading-relaxed text-slate-300">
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
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{f.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">© {new Date().getFullYear()} DevOz POS · Sistem kasir untuk pemilik bisnis.</p>
      </section>

      <section className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-white">
              <Icon name="point_of_sale" />
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">DevOz POS</span>
          </div>

          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Dashboard Owner</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Masuk ke akun Anda</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            Gunakan email dan password akun owner untuk membuka dashboard.
          </p>

          {expired && (
            <div role="status" className="mt-6 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
              <Icon name="info" className="mt-px shrink-0 text-amber-600" />
              <span>Sesi Anda sudah berakhir. Silakan masuk kembali.</span>
            </div>
          )}

          <form onSubmit={onSubmit} noValidate className={`${expired ? 'mt-5' : 'mt-8'} space-y-5`}>
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-slate-700">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                placeholder="nama@bisnis.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700">Password</label>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'login-error' : undefined}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-3 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-slate-50 disabled:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-slate-400 transition-colors hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                >
                  <Icon name={showPassword ? 'visibility_off' : 'visibility'} />
                </button>
              </div>
            </div>

            {error && (
              <div id="login-error" role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-700">
                <Icon name="error" className="mt-px shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <Icon name="progress_activity" className="animate-spin" />
                  Memeriksa…
                </>
              ) : (
                <>
                  Masuk
                  <Icon name="arrow_forward" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-5 text-xs leading-relaxed text-slate-500">
            Hanya untuk pemilik bisnis. Sesi tersimpan aman di browser ini selama 7 hari.
          </p>
        </div>
      </section>
    </main>
  );
}
