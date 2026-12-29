'use client';

import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Lock,
  Mail,
  Store,
  Tablet,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from './app-provider';
import { Button, Field, cn } from './ui';

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-fill text-on-primary">
        <Store size={22} />
      </span>
      <div>
        <p className="text-base font-bold leading-tight tracking-tight text-slate-900">DevOz POS</p>
        <p className="text-xs text-slate-500">Aplikasi Kasir</p>
      </div>
    </div>
  );
}

function LoginScreen() {
  const { login, openForgot } = useApp();
  const [email, setEmail] = useState('raka@devoz.id');
  const [password, setPassword] = useState('kasir123');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: { email?: string; password?: string } = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Format email tidak valid';
    if (password.length < 4) next.password = 'Kata sandi minimal 4 karakter';
    setErrors(next);
    if (Object.keys(next).length === 0) login(email.trim());
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-6 pb-8 pt-12">
      <Brand />

      <div className="mt-10">
        <h1 className="text-balance text-2xl font-bold leading-snug tracking-tight text-slate-900">
          Masuk untuk mulai melayani pelanggan.
        </h1>
        <p className="mt-2 text-pretty text-sm text-slate-500">
          Gunakan akun karyawan yang terdaftar di outlet Anda.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        <Field
          label="Email"
          icon={Mail}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="nama@devoz.id"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <div>
          <Field
            label="Kata sandi"
            icon={Lock}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Masukkan kata sandi"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            }
          />
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={openForgot} className="text-xs font-semibold text-primary hover:underline">
              Lupa kata sandi?
            </button>
          </div>
        </div>

        <Button type="submit" full className="h-12 text-[15px]">
          Masuk
          <ArrowRight size={18} />
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-slate-100 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
        <Info size={16} className="mt-0.5 shrink-0 text-slate-500" />
        <p>Ini prototype UI. Masukkan email dan kata sandi apa pun untuk mencoba alur aplikasi.</p>
      </div>

      <p className="mt-auto pt-8 text-center text-[11px] text-slate-400">
        Prototype 0.1 · Referensi UI untuk aplikasi Flutter
      </p>
    </div>
  );
}

function ForgotScreen() {
  const { backToLogin } = useApp();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Format email tidak valid');
      return;
    }
    setError(undefined);
    setSent(true);
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-6 pb-8 pt-6">
      <button
        type="button"
        onClick={backToLogin}
        aria-label="Kembali ke halaman masuk"
        className="grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
      >
        <ArrowLeft size={20} />
      </button>

      {sent ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 size={30} />
          </span>
          <h1 className="mt-5 text-xl font-bold text-slate-900">Tautan reset terkirim</h1>
          <p className="mt-2 max-w-xs text-pretty text-sm text-slate-500">
            Kami mengirim tautan untuk mengatur ulang kata sandi ke{' '}
            <span className="font-semibold text-slate-700">{email.trim()}</span>. Periksa kotak masuk atau folder spam.
          </p>
          <Button full className="mt-8 h-12" onClick={backToLogin}>
            Kembali ke halaman masuk
          </Button>
        </div>
      ) : (
        <>
          <span className="mt-8 grid h-14 w-14 place-items-center rounded-2xl bg-primary-soft text-primary">
            <KeyRound size={26} />
          </span>
          <h1 className="mt-5 text-xl font-bold tracking-tight text-slate-900">Lupa kata sandi?</h1>
          <p className="mt-2 text-pretty text-sm text-slate-500">
            Masukkan email terdaftar. Kami akan mengirim tautan untuk mengatur ulang kata sandi Anda.
          </p>
          <form onSubmit={submit} noValidate className="mt-6 space-y-4">
            <Field
              label="Email"
              icon={Mail}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="nama@devoz.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error}
            />
            <Button type="submit" full className="h-12 text-[15px]">
              Kirim tautan reset
            </Button>
          </form>
          <p className="mt-auto pt-8 text-xs text-slate-500">
            Ingat kata sandi Anda?{' '}
            <button type="button" onClick={backToLogin} className="font-semibold text-primary hover:underline">
              Masuk di sini
            </button>
          </p>
        </>
      )}
    </div>
  );
}

function OutletScreen() {
  const { outlets, chooseOutlet, cancelOutletSwitch, loggedIn, logout, user } = useApp();

  return (
    <div className="flex h-full flex-col overflow-y-auto px-6 pb-8 pt-6">
      <div className="flex items-center gap-2">
        {loggedIn ? (
          <button
            type="button"
            onClick={cancelOutletSwitch}
            aria-label="Batal ganti outlet"
            className="grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft size={20} />
          </button>
        ) : null}
        <Brand />
      </div>

      <h1 className="mt-8 text-xl font-bold tracking-tight text-slate-900">Pilih outlet</h1>
      <p className="mt-1.5 text-pretty text-sm text-slate-500">
        Pilih outlet tempat Anda bertugas. Perangkat kasir akan terhubung ke outlet ini.
      </p>

      <div className="mt-5 space-y-3">
        {outlets.map((outlet) => (
          <button
            key={outlet.id}
            type="button"
            onClick={() => chooseOutlet(outlet.id)}
            className="card flex w-full items-center gap-3 p-4 text-left transition-colors hover:border-primary focus-visible:border-primary"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
              <Store size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-900">{outlet.name}</span>
              <span className="mt-0.5 block truncate text-xs text-slate-500">{outlet.address}</span>
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                <Tablet size={12} />
                {outlet.deviceName} · {outlet.deviceCode}
              </span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-slate-400" />
          </button>
        ))}
      </div>

      <div className={cn('mt-auto pt-8 text-center text-xs text-slate-500')}>
        {loggedIn ? (
          <p>
            Masuk sebagai <span className="font-semibold text-slate-700">{user.email}</span>
          </p>
        ) : (
          <p>
            Masuk sebagai <span className="font-semibold text-slate-700">{user.email}</span> ·{' '}
            <button type="button" onClick={logout} className="font-semibold text-primary hover:underline">
              Bukan Anda?
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

export default function AuthScreen() {
  const { stage } = useApp();
  if (stage === 'forgot') return <ForgotScreen />;
  if (stage === 'outlet') return <OutletScreen />;
  return <LoginScreen />;
}
