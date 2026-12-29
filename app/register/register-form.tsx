'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../../components/ui';
import { AuthShell } from '../../components/auth-shell';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REQUEST_FAILED = 'Tidak dapat terhubung ke server. Coba lagi beberapa saat.';

function errorMessage(status: number, serverMessage?: string) {
  if (status === 409) return 'Email sudah terdaftar. Silakan masuk dengan akun tersebut.';
  if (status === 429) return 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.';
  if (status === 400 || status === 403) return serverMessage || 'Permintaan tidak valid.';
  return REQUEST_FAILED;
}

export default function RegisterForm() {
  const router = useRouter();
  const [business, setBusiness] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function validate() {
    if (!business.trim()) return 'Nama usaha wajib diisi.';
    if (!EMAIL_PATTERN.test(email.trim())) return 'Format email tidak valid.';
    if (password.length < 8) return 'Password minimal 8 karakter.';
    if (confirm !== password) return 'Konfirmasi password tidak sama.';
    return '';
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business: business.trim(), email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({})) as { error?: unknown };
      if (!res.ok) {
        setError(errorMessage(res.status, typeof data.error === 'string' ? data.error : undefined));
        return;
      }
      router.replace('/');
      router.refresh();
    } catch {
      setError(REQUEST_FAILED);
    } finally {
      setSubmitting(false);
    }
  }

  const invalid = Boolean(error);

  return (
    <AuthShell>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Dashboard Owner</p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Daftar akun owner</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
        Isi data usaha Anda. Satu outlet awal otomatis dibuat dengan nama usaha Anda.
      </p>

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <div>
          <label htmlFor="business" className="block text-xs font-semibold text-slate-700">Nama usaha</label>
          <input
            id="business"
            name="business"
            type="text"
            autoComplete="organization"
            maxLength={120}
            placeholder="Contoh: Kopi Senja"
            value={business}
            onChange={(e) => setBusiness(e.target.value)}
            disabled={submitting}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'register-error' : undefined}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-surface px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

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
            aria-invalid={invalid}
            aria-describedby={invalid ? 'register-error' : undefined}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-surface px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-semibold text-slate-700">Password</label>
          <div className="relative mt-1.5">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              aria-invalid={invalid}
              aria-describedby={invalid ? 'register-error' : undefined}
              className="h-10 w-full rounded-lg border border-slate-200 bg-surface pl-3 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-slate-50 disabled:text-slate-500"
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

        <div>
          <label htmlFor="confirm" className="block text-xs font-semibold text-slate-700">Ulangi password</label>
          <input
            id="confirm"
            name="confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Ketik ulang password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            disabled={submitting}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'register-error' : undefined}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-surface px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        {error && (
          <div id="register-error" role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-700">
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
              Memproses…
            </>
          ) : (
            <>
              Daftar
              <Icon name="arrow_forward" />
            </>
          )}
        </button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-5">
        <p className="text-center text-xs leading-relaxed text-slate-500">
          Sudah punya akun owner?{' '}
          <Link href="/login" className="font-semibold text-primary transition-colors hover:text-primary-hover">
            Masuk di sini
          </Link>
        </p>
        <p className="mt-2 text-center text-xs leading-relaxed text-slate-400">
          Sesi tersimpan aman di browser ini selama 7 hari.
        </p>
      </div>
    </AuthShell>
  );
}
