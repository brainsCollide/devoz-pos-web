'use client';
import { useState } from 'react';
import { Icon } from '../../../components/ui';
import { changePassword, logoutAll } from './actions';

type Notice = { tone: 'ok' | 'error'; text: string } | null;

export default function AccountSettings({ email }: { email: string }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setNotice(null);
    if (!current) {
      setNotice({ tone: 'error', text: 'Password saat ini wajib diisi.' });
      return;
    }
    if (next.length < 8) {
      setNotice({ tone: 'error', text: 'Password baru minimal 8 karakter.' });
      return;
    }
    if (next !== confirm) {
      setNotice({ tone: 'error', text: 'Konfirmasi password baru tidak sama.' });
      return;
    }
    if (next === current) {
      setNotice({ tone: 'error', text: 'Password baru harus berbeda dari password saat ini.' });
      return;
    }
    setSaving(true);
    const res = await changePassword({ currentPassword: current, newPassword: next });
    setSaving(false);
    if (!res.ok) {
      setNotice({ tone: 'error', text: res.error });
      return;
    }
    setCurrent('');
    setNext('');
    setConfirm('');
    setNotice({ tone: 'ok', text: 'Password berhasil diganti. Semua sesi lain sudah dikeluarkan.' });
  }

  async function onLogoutAll() {
    if (loggingOut) return;
    setLogoutError('');
    setLoggingOut(true);
    const res = await logoutAll();
    // Bila berhasil, server action mengalihkan ke /login sebelum baris ini dijalankan.
    if (res && !res.ok) {
      setLogoutError(res.error);
      setLoggingOut(false);
      setConfirmLogout(false);
    }
  }

  const formInvalid = !current || !next || !confirm;

  return (
    <div className="max-w-3xl space-y-3">
      <section className="card p-4" aria-labelledby="change-password-title">
        <div className="flex items-start gap-2">
          <Icon name="lock_reset" className="mt-0.5 shrink-0 text-primary" />
          <div>
            <h2 id="change-password-title" className="font-bold">Ganti Password</h2>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Akun owner: <span className="font-semibold text-slate-700">{email}</span>. Setelah password diganti, semua
              sesi di perangkat lain otomatis keluar.
            </p>
          </div>
        </div>
        <form onSubmit={onSubmit} noValidate className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold">Password saat ini</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              maxLength={200}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              disabled={saving}
              aria-invalid={notice?.tone === 'error'}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Password baru</span>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              maxLength={200}
              placeholder="Minimal 8 karakter"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              disabled={saving}
              aria-invalid={notice?.tone === 'error'}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Ulangi password baru</span>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              maxLength={200}
              placeholder="Ketik ulang password baru"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              disabled={saving}
              aria-invalid={notice?.tone === 'error'}
            />
          </label>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3 sm:col-span-2">
            {notice?.tone === 'ok' && <span role="status" className="mr-auto text-xs text-emerald-700">{notice.text}</span>}
            {notice?.tone === 'error' && <span role="alert" className="mr-auto text-xs text-red-600">{notice.text}</span>}
            <button type="submit" className="btn-primary" disabled={saving || formInvalid}>
              {saving ? 'Menyimpan…' : 'Ganti Password'}
            </button>
          </div>
        </form>
      </section>

      <section className="card p-4" aria-labelledby="logout-all-title">
        <div className="flex items-start gap-2">
          <Icon name="devices" className="mt-0.5 shrink-0 text-primary" />
          <div>
            <h2 id="logout-all-title" className="font-bold">Keluar dari Semua Sesi</h2>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Mencabut semua sesi login owner di semua browser dan perangkat. Anda perlu masuk lagi setelahnya. Transaksi
              dan data perangkat kasir tidak terpengaruh.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          {logoutError && <span role="alert" className="mr-auto text-xs text-red-600">{logoutError}</span>}
          <div className="ml-auto flex items-center gap-2">
            {confirmLogout ? (
              <>
                <button
                  type="button"
                  className="btn-primary !bg-[#dc2626] hover:!bg-[#b91c1c]"
                  disabled={loggingOut}
                  onClick={onLogoutAll}
                >
                  {loggingOut ? 'Keluar…' : 'Ya, keluar dari semua sesi'}
                </button>
                <button type="button" className="btn-outline" disabled={loggingOut} onClick={() => setConfirmLogout(false)}>
                  Batal
                </button>
              </>
            ) : (
              <button type="button" className="btn-outline text-red-600" onClick={() => { setConfirmLogout(true); setLogoutError(''); }}>
                <Icon name="logout" />Keluar dari semua sesi
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
