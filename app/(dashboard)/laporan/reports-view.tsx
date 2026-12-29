'use client';
import { useState } from 'react';
import { Badge, Icon, PageHeader } from '../../../components/ui';
import DailyReportView from './daily-report';
import ShiftReportView from './shift-report';
import { SAMPLE_DAILY, SAMPLE_SHIFTS } from './data';

const TABS = [
  { id: 'harian', label: 'Penjualan Harian' },
  { id: 'shift', label: 'Rekap Shift' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function ReportsView() {
  const [tab, setTab] = useState<TabId>('harian');
  const [date, setDate] = useState(SAMPLE_DAILY.date);
  const [from, setFrom] = useState(SAMPLE_SHIFTS.from);
  const [to, setTo] = useState(SAMPLE_SHIFTS.to);

  return (
    <>
      <PageHeader title="Laporan" desc="Penjualan harian dan rekap shift untuk owner.">
        <Badge tone="gray">Data contoh</Badge>
        <button type="button" className="btn-outline"><Icon name="download" />Export</button>
      </PageHeader>

      <div role="tablist" aria-label="Jenis laporan" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="report-panel"
            onClick={() => setTab(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-2.5 py-2 text-xs font-semibold ${tab === t.id ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id="report-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-4">
        {tab === 'harian' ? (
          <DailyReportView report={SAMPLE_DAILY} date={date} onDateChange={setDate} />
        ) : (
          <ShiftReportView report={SAMPLE_SHIFTS} from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
        )}
      </div>
    </>
  );
}
