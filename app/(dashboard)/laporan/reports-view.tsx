'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, PageHeader } from '../../../components/ui';
import DailyReportView from './daily-report';
import ShiftReportView from './shift-report';
import AdjustmentsReportView from './adjustments-report';
import { downloadCsv } from '../../../lib/csv';
import { ORDER_STATUS_LABEL, PAYMENT_METHOD_META, type AdjustmentsReport, type DailyReport, type ShiftReport } from './data';

export type ReportTab = 'harian' | 'shift' | 'penyesuaian';

const TABS: { id: ReportTab; label: string }[] = [
  { id: 'harian', label: 'Penjualan Harian' },
  { id: 'shift', label: 'Rekap Shift' },
  { id: 'penyesuaian', label: 'Void, Diskon & Refund' },
];

type ReportsViewProps = {
  tab: ReportTab;
  date: string;
  from: string;
  to: string;
  outletId: string | null;
  outlets: { id: string; name: string }[];
  daily: DailyReport | null;
  dailyError: string | null;
  shifts: ShiftReport | null;
  shiftsError: string | null;
  adjustments: AdjustmentsReport | null;
  adjustmentsError: string | null;
};

function ReportError({ message }: { message: string }) {
  return (
    <div role="alert" className="card flex items-start gap-2 p-4 text-xs leading-relaxed text-red-700">
      <Icon name="error" className="mt-px shrink-0 text-red-600" />
      <div>
        <p className="font-semibold">Gagal memuat laporan</p>
        <p>{message}</p>
      </div>
    </div>
  );
}

export default function ReportsView({
  tab, date, from, to, outletId, outlets, daily, dailyError, shifts, shiftsError, adjustments, adjustmentsError,
}: ReportsViewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function navigate(next: Partial<{ tab: ReportTab; date: string; from: string; to: string; outlet: string }>) {
    const value = { tab, date, from, to, outlet: outletId ?? '', ...next };
    const params = new URLSearchParams();
    if (value.tab !== 'harian') params.set('tab', value.tab);
    params.set('date', value.date);
    params.set('from', value.from);
    params.set('to', value.to);
    if (value.outlet) params.set('outlet', value.outlet);
    startTransition(() => router.replace(`/laporan?${params.toString()}`, { scroll: false }));
  }

  function onDateChange(value: string) {
    if (value) navigate({ date: value });
  }

  function onFromChange(value: string) {
    if (value) navigate(value > to ? { from: value, to: value } : { from: value });
  }

  function onToChange(value: string) {
    if (value) navigate(value < from ? { from: value, to: value } : { to: value });
  }

  function onExport() {
    if (tab === 'harian' && daily) {
      downloadCsv(`laporan-harian-${daily.date}.csv`, [
        ['Jam (WIB)', 'Transaksi', 'Penjualan (Rp)'],
        ...daily.hours.map((h) => [`${String(h.hour).padStart(2, '0')}:00`, h.transactions, h.amount]),
        ['Total', daily.summary.transactions, daily.summary.total],
      ]);
    } else if (tab === 'shift' && shifts) {
      downloadCsv(`rekap-shift-${shifts.from}_${shifts.to}.csv`, [
        ['Outlet', 'Kasir', 'Dibuka', 'Ditutup', 'Modal Awal (Rp)', 'Penjualan (Rp)', 'Tunai (Rp)', 'Kas Masuk (Rp)', 'Kas Keluar (Rp)', 'Refund (Rp)', 'Non-tunai (Rp)', 'Kas Seharusnya (Rp)', 'Kas Fisik (Rp)', 'Selisih (Rp)', 'Status'],
        ...shifts.shifts.map((s) => [
          s.outlet_name, s.cashier_name, s.opened_at, s.closed_at ?? '', s.opening_cash, s.total_sales,
          s.cash_sales, s.cash_in, s.cash_out, s.refund_total, s.non_cash_sales, s.expected_cash, s.counted_cash ?? '', s.difference ?? '', s.closed_at ? 'Ditutup' : 'Berjalan',
        ]),
        ['Total', '', '', '', '', shifts.totals.total_sales, shifts.totals.cash_sales, shifts.totals.cash_in, shifts.totals.cash_out, shifts.totals.refund_total, shifts.totals.non_cash_sales, '', '', shifts.totals.difference, ''],
      ]);
    } else if (tab === 'penyesuaian' && adjustments) {
      downloadCsv(`penyesuaian-${adjustments.from}_${adjustments.to}.csv`, [
        ['Jenis', 'Waktu', 'Struk', 'Outlet', 'Keterangan', 'Kasir', 'Disetujui', 'Nominal (Rp)'],
        ...adjustments.voids.map((v) => ['Void item', v.voided_at, v.receipt_no, v.outlet_name, `${v.name} x${v.qty}: ${v.reason}`, v.cashier_name, v.voided_by_name, v.amount]),
        ...adjustments.discounts.map((d) => ['Diskon', d.created_at, d.receipt_no, d.outlet_name, `Status ${ORDER_STATUS_LABEL[d.order_status]}`, d.cashier_name, d.approved_by_name ?? '', d.discount]),
        ...adjustments.refunds.map((r) => ['Refund', r.created_at, r.receipt_no, r.outlet_name, `${PAYMENT_METHOD_META[r.method].label}: ${r.reason}`, r.employee_name, r.approved_by_name, r.amount]),
      ]);
    }
  }

  const canExport = tab === 'harian' ? Boolean(daily) : tab === 'shift' ? Boolean(shifts) : Boolean(adjustments);

  return (
    <>
      <PageHeader title="Laporan" desc="Penjualan harian dan rekap shift untuk owner.">
        <button type="button" className="btn-outline disabled:opacity-50" onClick={onExport} disabled={!canExport || pending}>
          <Icon name="download" />Export CSV
        </button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200">
        <div role="tablist" aria-label="Jenis laporan" className="flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="report-panel"
              onClick={() => navigate({ tab: t.id })}
              className={`-mb-px whitespace-nowrap border-b-2 px-2.5 py-2 text-xs font-semibold ${tab === t.id ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2 pb-1">
          {pending && (
            <span role="status" className="flex items-center gap-1 text-[11px] text-slate-500">
              <Icon name="progress_activity" className="animate-spin" />Memuat…
            </span>
          )}
          {outlets.length > 1 && (
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-semibold">Outlet</span>
              <select className="input w-44" value={outletId ?? ''} onChange={(e) => navigate({ outlet: e.target.value })}>
                <option value="">Semua outlet</option>
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      <div
        id="report-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        aria-busy={pending}
        className={`mt-4 transition-opacity ${pending ? 'pointer-events-none opacity-60' : ''}`}
      >
        {tab === 'harian' ? (
          dailyError ? <ReportError message={dailyError} />
            : daily ? <DailyReportView report={daily} date={date} onDateChange={onDateChange} /> : null
        ) : tab === 'shift' ? (
          shiftsError ? <ReportError message={shiftsError} />
            : shifts ? <ShiftReportView report={shifts} from={from} to={to} onFromChange={onFromChange} onToChange={onToChange} /> : null
        ) : (
          adjustmentsError ? <ReportError message={adjustmentsError} />
            : adjustments ? <AdjustmentsReportView report={adjustments} from={from} to={to} onFromChange={onFromChange} onToChange={onToChange} /> : null
        )}
      </div>
    </>
  );
}
