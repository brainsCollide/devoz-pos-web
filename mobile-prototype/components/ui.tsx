'use client';

import {
  AlertCircle,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'outline' | 'soft' | 'ghost' | 'danger';
  full?: boolean;
};

const BUTTON_VARIANT = {
  primary: 'btn btn-primary',
  outline: 'btn btn-outline',
  soft: 'btn btn-soft',
  ghost: 'btn btn-ghost',
  danger: 'btn btn-danger',
} as const;

export function Button({ variant = 'primary', full, className, type, ...props }: ButtonProps) {
  return <button type={type ?? 'button'} className={cn(BUTTON_VARIANT[variant], full && 'w-full', className)} {...props} />;
}

const TONES = {
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  blue: 'bg-primary-soft text-primary',
  gray: 'bg-slate-100 text-slate-600',
} as const;

export type Tone = keyof typeof TONES;

export function Badge({ tone = 'gray', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold', TONES[tone], className)}>
      {children}
    </span>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full transition-colors',
        checked ? 'bg-primary-fill' : 'bg-slate-300',
      )}
    >
      <span
        className={cn(
          'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow-sm transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn('flex rounded-xl bg-slate-100 p-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-9 flex-1 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors',
            value === option.value ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-500',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: LucideIcon;
  error?: string;
  hint?: string;
  rightSlot?: ReactNode;
};

export function Field({ label, icon: Icon, error, hint, rightSlot, id, className, ...props }: FieldProps) {
  const inputId = id ?? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const errorId = `${inputId}-error`;
  return (
    <div>
      <label className="label" htmlFor={inputId}>
        {label}
      </label>
      <div className="relative">
        {Icon && <Icon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />}
        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'input',
            Icon && 'pl-10',
            rightSlot ? 'pr-12' : null,
            error && 'border-red-500 focus:border-red-500 focus:ring-red-50',
            className,
          )}
          {...props}
        />
        {rightSlot && <div className="absolute right-1.5 top-1/2 -translate-y-1/2">{rightSlot}</div>}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600">
          <AlertCircle size={14} />
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function TrendPill({ value, onPrimary = false }: { value: number; onPrimary?: boolean }) {
  const up = value >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        onPrimary ? 'bg-primary-hover text-on-primary' : up ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700',
      )}
    >
      <Icon size={13} />
      {up ? '+' : ''}
      {value.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
    </span>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  tall = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Tutup panel"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 z-50 animate-fade-in cursor-default bg-slate-900/50"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Panel'}
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 mx-auto flex w-full max-w-[430px] animate-sheet-up flex-col rounded-t-3xl bg-surface shadow-sheet',
          tall ? 'h-[92dvh]' : 'max-h-[88dvh]',
        )}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-200" />
        {title && (
          <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">{title}</h2>
              {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-2">{children}</div>
        {footer && <div className="safe-bottom shrink-0 border-t border-slate-200 bg-surface px-5 py-3">{footer}</div>}
      </div>
    </>
  );
}

export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
        <Icon size={22} />
      </span>
      <p className="mt-3 text-sm font-semibold text-slate-800">{title}</p>
      <p className="mt-1 max-w-60 text-xs text-slate-500">{description}</p>
    </div>
  );
}

export function BarChart({
  data,
  height = 128,
  formatValue,
  activeIndex,
  onActiveChange,
}: {
  data: { label: string; value: number }[];
  height?: number;
  formatValue: (value: number) => string;
  activeIndex?: number | null;
  onActiveChange?: (index: number | null) => void;
}) {
  const [internalActive, setInternalActive] = useState<number | null>(null);
  const active = activeIndex !== undefined ? activeIndex : internalActive;
  const setActive = (index: number | null) => {
    if (onActiveChange) onActiveChange(index);
    else setInternalActive(index);
  };
  const max = Math.max(1, ...data.map((d) => d.value));
  const labelEvery = data.length > 9 ? 2 : 1;
  const selected = active !== null && active >= 0 && active < data.length ? data[active] : null;

  return (
    <div>
      <div className="mb-2 flex h-5 items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-slate-500">
          {selected ? `Pukul / periode ${selected.label}` : 'Ketuk batang untuk melihat nominal'}
        </span>
        <span className="font-bold text-slate-900">{selected ? formatValue(selected.value) : ''}</span>
      </div>
      <div className="flex items-end gap-1" style={{ height }}>
        {data.map((d, index) => {
          const ratio = d.value / max;
          const isActive = active === index;
          return (
            <button
              key={`${d.label}-${index}`}
              type="button"
              aria-label={`${d.label}: ${formatValue(d.value)}`}
              aria-pressed={isActive}
              onClick={() => setActive(isActive ? null : index)}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
            >
              <span
                className={cn(
                  'w-full max-w-[16px] rounded-full transition-all',
                  d.value === 0 ? 'bg-slate-200' : isActive ? 'bg-primary-fill' : 'bg-primary-light hover:bg-primary',
                )}
                style={{ height: `${Math.max(d.value === 0 ? 3 : 8, ratio * 100)}%` }}
              />
              <span
                className={cn(
                  'text-[10px] leading-none',
                  isActive ? 'font-bold text-slate-900' : 'text-slate-400',
                  index % labelEvery === 0 || data.length <= 8 ? 'opacity-100' : 'opacity-0',
                )}
              >
                {d.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ToastHost({ toast }: { toast: string | null }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] mx-auto flex w-full max-w-[430px] justify-center px-6">
      {toast && (
        <div className="flex animate-slide-up items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-50 shadow-lg">
          <CheckCircle2 size={15} className="shrink-0" />
          {toast}
        </div>
      )}
    </div>
  );
}

export function ListRow({
  icon: Icon,
  title,
  subtitle,
  right,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-semibold text-slate-800">{title}</span>
        {subtitle && <span className="block truncate text-xs text-slate-500">{subtitle}</span>}
      </span>
      {right}
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
        {content}
      </button>
    );
  }
  return <div className="flex items-center gap-3 px-4 py-3">{content}</div>;
}
