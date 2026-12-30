'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from './ui';
import ThemeToggle from './ThemeToggle';
import type { NotificationSummary } from '../lib/notifications';

export default function Header({ outlet, notifications, onMenu }: { outlet: string; notifications: NotificationSummary; onMenu: () => void }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { total } = notifications;
  const activeItems = notifications.items.filter((item) => item.count > 0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-end gap-2 border-b border-slate-200 bg-surface px-4">
      <button onClick={onMenu} aria-label="Buka menu" className="mr-auto text-slate-600 md:hidden"><Icon name="menu" /></button>
      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Icon name="storefront" />{outlet}</span>
      <ThemeToggle />
      <div ref={wrapRef} className="relative">
        <button
          ref={buttonRef}
          type="button"
          aria-label={total > 0 ? `Notifikasi, ${total} perlu ditangani` : 'Notifikasi'}
          aria-expanded={open}
          aria-controls="notification-panel"
          onClick={() => setOpen((v) => !v)}
          className="relative grid h-8 w-8 place-items-center rounded-md hover:bg-slate-100"
        >
          <Icon name="notifications" />
          {total > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white tabular-nums">
              {total > 99 ? '99+' : total}
            </span>
          )}
        </button>
        {open && (
          <div id="notification-panel" role="region" aria-label="Notifikasi" className="absolute right-0 top-10 z-40 w-72 rounded-lg border border-slate-200 bg-surface p-3 shadow-lg">
            <h2 className="text-xs font-bold">Notifikasi</h2>
            {activeItems.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Tidak ada notifikasi. Stok bahan aman dan tidak ada transaksi yang perlu ditinjau.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {activeItems.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between gap-2 py-2 text-xs font-semibold text-slate-700 hover:text-primary"
                    >
                      <span className="flex items-center gap-1.5"><Icon name={item.icon} />{item.label}</span>
                      <span className="tabular-nums text-red-600">{item.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
