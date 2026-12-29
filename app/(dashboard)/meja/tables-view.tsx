'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Icon, PageHeader, Stats } from '../../../components/ui';
import { areaLabel, summarizeAreas } from '../../../lib/tables';
import type { DiningTable, Outlet } from '../../../lib/dashboard-types';
import { setTableActive } from './actions';
import TableForm from './table-form';
import AreaForm from './area-form';

const PAGE_SIZE = 12;

export default function TablesView({
  tables,
  outlets,
}: {
  tables: DiningTable[];
  outlets: Pick<Outlet, 'id' | 'name'>[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [area, setArea] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ table: DiningTable | null } | null>(null);
  const [areaForm, setAreaForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const areas = summarizeAreas(tables);
  const selectedArea = area !== null && areas.some((a) => a.area === area) ? area : null;
  const activeTables = tables.filter((t) => t.active);
  const areaNames = areas.map((a) => a.area).filter(Boolean);
  const outletName = new Map(outlets.map((o) => [o.id, o.name]));

  const keyword = query.trim().toLowerCase();
  const filtered = tables.filter((t) => {
    if (selectedArea !== null && t.area.trim() !== selectedArea) return false;
    if (!keyword) return true;
    return (
      t.name.toLowerCase().includes(keyword) ||
      areaLabel(t.area).toLowerCase().includes(keyword) ||
      (outletName.get(t.outlet_id) ?? '').toLowerCase().includes(keyword)
    );
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);

  function selectArea(next: string | null) {
    setArea(next);
    setPage(1);
  }

  async function toggleActive(table: DiningTable) {
    if (busyId) return;
    setError('');
    setBusyId(table.id);
    const res = await setTableActive(table.id, !table.active);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <PageHeader title="Meja & Area" desc="Denah, area, dan status aktif meja.">
        <button type="button" className="btn-outline" onClick={() => setAreaForm(true)}>
          <Icon name="edit_note" />Kelola Area
        </button>
        <button type="button" className="btn-primary" onClick={() => setForm({ table: null })}>
          <Icon name="add" />Tambah Meja
        </button>
      </PageHeader>

      <Stats items={[
        { label: 'Total Meja', value: String(tables.length), icon: 'table_restaurant', note: `${areas.length} area terdaftar` },
        { label: 'Meja Aktif', value: String(activeTables.length), icon: 'event_available', note: 'Tersedia untuk transaksi' },
        { label: 'Meja Nonaktif', value: String(tables.length - activeTables.length), icon: 'event_busy', note: 'Tidak tampil di kasir' },
        { label: 'Area Terpakai', value: String(areaNames.length), icon: 'grid_view', note: areaNames.length ? areaNames.slice(0, 2).join(', ') + (areaNames.length > 2 ? ', …' : '') : 'Belum ada area' },
      ]} />

      <section className="card min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={selectedArea === null}
              onClick={() => selectArea(null)}
              className={selectedArea === null ? 'btn-primary' : 'btn-outline'}
            >
              Semua Area ({tables.length})
            </button>
            {areas.map((a) => (
              <button
                key={a.area || '__none'}
                type="button"
                aria-pressed={selectedArea === a.area}
                onClick={() => selectArea(a.area)}
                className={selectedArea === a.area ? 'btn-primary' : 'btn-outline'}
              >
                {a.label} ({a.total})
              </button>
            ))}
          </div>
          <label className="relative block">
            <span className="sr-only">Cari meja</span>
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="Cari meja, area, outlet..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              className="input max-w-60 pl-8"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mx-3 mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        {filtered.length === 0 ? (
          <div className="grid place-items-center gap-1 px-4 py-10 text-center">
            <Icon name="table_restaurant" className="!text-[32px] text-slate-300" />
            <p className="font-semibold">{tables.length === 0 ? 'Belum ada meja' : 'Tidak ada meja yang cocok'}</p>
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">
              {tables.length === 0
                ? 'Tambahkan meja pertama beserta area dan outletnya agar muncul di aplikasi kasir.'
                : 'Ubah kata kunci pencarian atau pilih area lain.'}
            </p>
            {tables.length === 0 && (
              <button type="button" className="btn-primary mt-2" onClick={() => setForm({ table: null })}>
                <Icon name="add" />Tambah Meja
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {rows.map((t) => (
                <article key={t.id} className={`rounded-lg border border-slate-200 bg-surface p-3 ${t.active ? '' : 'opacity-70'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-bold" title={t.name}>{t.name}</p>
                    <Badge tone={t.active ? 'green' : 'gray'}>{t.active ? 'Aktif' : 'Nonaktif'}</Badge>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                    <Icon name="grid_view" className="!text-[13px]" />{areaLabel(t.area)}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">Outlet: {outletName.get(t.outlet_id) ?? '—'}</p>
                  <div className="mt-3 flex gap-1.5">
                    <button
                      type="button"
                      className="btn-outline flex-1"
                      onClick={() => setForm({ table: t })}
                      aria-label={`Ubah ${t.name}`}
                    >
                      <Icon name="edit" />Ubah
                    </button>
                    <button
                      type="button"
                      className={`${t.active ? 'btn-outline' : 'btn-primary'} flex-1`}
                      onClick={() => toggleActive(t)}
                      disabled={busyId === t.id}
                      aria-label={t.active ? `Nonaktifkan ${t.name}` : `Aktifkan ${t.name}`}
                    >
                      <Icon name={t.active ? 'delete' : 'restore'} />{t.active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500">
              <span>Menampilkan {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} dari {filtered.length} meja</span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button>
                  <span className="px-1 tabular-nums">Hal {currentPage} / {pageCount}</span>
                  <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Berikutnya</button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {form && (
        <TableForm table={form.table} outlets={outlets} areas={areaNames} onClose={() => setForm(null)} />
      )}
      {areaForm && <AreaForm areas={areas} onClose={() => setAreaForm(false)} />}
    </>
  );
}
