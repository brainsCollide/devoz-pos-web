'use client';

import { CircleUserRound, LayoutGrid, Package, ReceiptText, ShoppingBag, type LucideIcon } from 'lucide-react';
import { useApp, type Tab } from './app-provider';
import { cn } from './ui';

const ITEMS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Beranda', icon: LayoutGrid },
  { id: 'pos', label: 'Kasir', icon: ShoppingBag },
  { id: 'transactions', label: 'Transaksi', icon: ReceiptText },
  { id: 'products', label: 'Produk', icon: Package },
  { id: 'more', label: 'Lainnya', icon: CircleUserRound },
];

export default function BottomNav() {
  const { tab, overlay, setTab } = useApp();
  const activeTab = overlay ? null : tab;

  return (
    <nav
      aria-label="Navigasi utama"
      className="safe-bottom shrink-0 border-t border-slate-200 bg-surface px-2 pt-1.5"
    >
      <div className="flex items-center justify-between">
        {ITEMS.map((item) => {
          const active = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1"
            >
              <span
                className={cn(
                  'grid h-7 w-12 place-items-center rounded-full transition-colors',
                  active ? 'bg-primary-soft text-primary' : 'text-slate-400',
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.3 : 2} />
              </span>
              <span className={cn('text-[10px]', active ? 'font-bold text-primary' : 'font-medium text-slate-500')}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
