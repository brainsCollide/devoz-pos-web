export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`material-symbols-outlined !text-[18px] !leading-none ${className}`}>{name}</span>;
}

export function EmptyState({ icon, title, desc, action }: { icon: string; title: string; desc: string; action?: React.ReactNode }) {
  return (
    <div className="grid place-items-center gap-1 px-4 py-10 text-center">
      <Icon name={icon} className="!text-[32px] text-slate-300" />
      <p className="font-semibold">{title}</p>
      <p className="max-w-sm text-xs leading-relaxed text-slate-500">{desc}</p>
      {action}
    </div>
  );
}

export function ErrorState({ title, message, onRetry, retryLabel = 'Coba Lagi' }: { title: string; message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="card mx-auto mt-6 grid max-w-md place-items-center gap-1 p-6 text-center">
      <Icon name="cloud_off" className="!text-[32px] text-slate-400" />
      <h1 className="mt-1 text-base font-bold">{title}</h1>
      <p className="text-xs leading-relaxed text-slate-500">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="btn-primary mt-3">{retryLabel}</button>}
    </div>
  );
}

export function PageHeader({ title, desc, children }: { title: string; desc: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h1 className="text-lg font-bold">{title}</h1>
        <p className="text-xs text-slate-500">{desc}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Stats({ items }: { items: { label: string; value: string; icon: string; note?: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="card p-3">
          <div className="flex items-center justify-between text-xs text-slate-500">{s.label}<Icon name={s.icon} className="text-primary" /></div>
          <p className="mt-1 text-lg font-bold">{s.value}</p>
          {s.note && <p className="text-[11px] text-slate-500">{s.note}</p>}
        </div>
      ))}
    </div>
  );
}

const TONES = {
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  blue: 'bg-primary-soft text-primary',
  gray: 'bg-slate-100 text-slate-600',
};
export type Tone = keyof typeof TONES;

export function Badge({ tone = 'gray', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${TONES[tone]}`}>{children}</span>;
}

export function Chips({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((label, i) => <button key={label} className={i === 0 ? 'btn-primary' : 'btn-outline'}>{label}</button>)}
    </div>
  );
}

export function Search({ placeholder }: { placeholder: string }) {
  return <input type="search" placeholder={placeholder} aria-label={placeholder} className="input max-w-60" />;
}

export function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead className="border-y border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-slate-50">
              {row.map((cell, j) => <td key={j} className="whitespace-nowrap px-3 py-2">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Item({ name, sub }: { name: string; sub: string }) {
  return <div><p className="font-semibold">{name}</p><p className="text-[11px] text-slate-500">{sub}</p></div>;
}

export function Actions({ icons }: { icons: string[] }) {
  return (
    <div className="flex gap-1">
      {icons.map((n) => <button key={n} aria-label={n} className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"><Icon name={n} /></button>)}
    </div>
  );
}

export function Pagination({ info, pages }: { info: string; pages: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500">
      {info}
      <div className="flex gap-1">
        <button className="btn-outline">Sebelumnya</button>
        {Array.from({ length: pages }, (_, i) => <button key={i} className={i === 0 ? 'btn-primary' : 'btn-outline'}>{i + 1}</button>)}
        <button className="btn-outline">Berikutnya</button>
      </div>
    </div>
  );
}
