'use client';
import { useEffect, useState } from 'react';
import { Icon } from './ui';

const STORAGE_KEY = 'devoz-theme';

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'dark' : 'light');
    } catch {
      // penyimpanan diblokir: tema tetap berlaku untuk sesi ini
    }
    setDark(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Gunakan mode terang' : 'Gunakan mode gelap'}
      title={dark ? 'Mode terang' : 'Mode gelap'}
      aria-pressed={dark}
      className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100"
    >
      <Icon name={dark ? 'light_mode' : 'dark_mode'} />
    </button>
  );
}
