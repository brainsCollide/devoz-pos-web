import { Icon } from './ui';
import ThemeToggle from './ThemeToggle';

export default function Header({ outlet, onMenu }: { outlet: string; onMenu: () => void }) {
  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-end gap-2 border-b border-slate-200 bg-surface px-4">
      <button onClick={onMenu} aria-label="Buka menu" className="mr-auto text-slate-600 md:hidden"><Icon name="menu" /></button>
      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Icon name="storefront" />{outlet}</span>
      <ThemeToggle />
      <button aria-label="Notifikasi" className="relative grid h-8 w-8 place-items-center rounded-md hover:bg-slate-100">
        <Icon name="notifications" />
        <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-red-500" />
      </button>
    </header>
  );
}
