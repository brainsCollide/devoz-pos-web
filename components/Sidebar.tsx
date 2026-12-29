'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV } from '../lib/nav';
import { Icon } from './ui';

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-slate-900/30 md:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-52 flex-col border-r border-slate-200 bg-white transition-transform md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-12 items-center gap-2 border-b border-slate-200 px-3">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-primary text-white"><Icon name="point_of_sale" /></span>
          <span className="text-sm font-bold text-primary">DevOz POS</span>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {NAV.map((item) => {
            const active = path === item.href;
            return (
              <Link key={item.href} href={item.href} onClick={onClose} aria-current={active ? 'page' : undefined}
                className={`flex h-8 items-center gap-2 rounded-md px-2 text-[13px] ${active ? 'bg-primary-soft font-semibold text-primary' : 'text-slate-600 hover:bg-slate-100'}`}>
                <Icon name={item.icon} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-slate-200 p-3 text-xs">
          <p className="truncate font-semibold">Devin Owner</p>
          <p className="truncate text-slate-500">owner@devozpos.com</p>
        </div>
      </aside>
    </>
  );
}
