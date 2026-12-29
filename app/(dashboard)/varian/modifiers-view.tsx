'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Icon, Item, PageHeader, Stats, Table } from '../../../components/ui';
import type { Modifier, ModifierGroup, Product, ProductGroup } from '../../../lib/dashboard-types';
import { groupKind, groupKindLabel, summarizeGroups } from '../../../lib/modifiers';
import { setGroupActive } from './actions';
import GroupForm from './group-form';
import ModifierManager from './modifier-manager';

const PAGE_SIZE = 10;
type KindFilter = 'all' | 'variant' | 'addon';

export default function ModifiersView({
  groups,
  modifiers,
  products,
  productGroups,
}: {
  groups: ModifierGroup[];
  modifiers: Modifier[];
  products: Product[];
  productGroups: ProductGroup[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ group: ModifierGroup | null } | null>(null);
  const [optionsGroupId, setOptionsGroupId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const summaryById = useMemo(
    () => new Map(summarizeGroups(groups, modifiers, productGroups).map((s) => [s.id, s])),
    [groups, modifiers, productGroups],
  );

  const optionsByGroup = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const m of modifiers) {
      const list = map.get(m.group_id) ?? [];
      list.push(m.name);
      map.set(m.group_id, list);
    }
    return map;
  }, [modifiers]);

  const productNamesByGroup = useMemo(() => {
    const names = new Map(products.map((p) => [p.id, p.name]));
    const map = new Map<string, string[]>();
    for (const pg of productGroups) {
      const name = names.get(pg.product_id);
      if (!name) continue;
      const list = map.get(pg.group_id) ?? [];
      list.push(name);
      map.set(pg.group_id, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.localeCompare(b, 'id'));
    return map;
  }, [products, productGroups]);

  const variantCount = groups.filter((g) => groupKind(g) === 'variant').length;
  const addonCount = groups.length - variantCount;
  const activeGroupCount = groups.filter((g) => g.active).length;
  const activeOptionCount = modifiers.filter((m) => m.active).length;

  const keyword = query.trim().toLowerCase();
  const filtered = groups.filter((g) => {
    if (kindFilter !== 'all' && groupKind(g) !== kindFilter) return false;
    if (!keyword) return true;
    return g.name.toLowerCase().includes(keyword)
      || (optionsByGroup.get(g.id) ?? []).some((n) => n.toLowerCase().includes(keyword));
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);

  const optionsGroup = optionsGroupId ? groups.find((g) => g.id === optionsGroupId) ?? null : null;

  function selectKind(kind: KindFilter) {
    setKindFilter(kind);
    setPage(1);
  }

  async function toggleActive(group: ModifierGroup) {
    if (busyId) return;
    setError('');
    setBusyId(group.id);
    const res = await setGroupActive(group.id, !group.active);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <PageHeader title="Varian & Tambahan" desc="Grup pilihan yang muncul saat item dipesan di kasir.">
        <button type="button" className="btn-primary" onClick={() => setForm({ group: null })}>
          <Icon name="add" />Tambah Grup
        </button>
      </PageHeader>

      <Stats items={[
        { label: 'Total Grup', value: String(groups.length), icon: 'tune', note: `${activeGroupCount} aktif` },
        { label: 'Varian', value: String(variantCount), icon: 'straighten', note: 'Wajib pilih tepat 1' },
        { label: 'Tambahan', value: String(addonCount), icon: 'add_circle', note: 'Opsional, dibatasi maksimal' },
        { label: 'Pilihan Aktif', value: String(activeOptionCount), icon: 'checklist', note: `${modifiers.length} total pilihan` },
      ]} />

      <section className="card min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={kindFilter === 'all'}
              onClick={() => selectKind('all')}
              className={kindFilter === 'all' ? 'btn-primary' : 'btn-outline'}
            >
              Semua Grup ({groups.length})
            </button>
            <button
              type="button"
              aria-pressed={kindFilter === 'variant'}
              onClick={() => selectKind('variant')}
              className={kindFilter === 'variant' ? 'btn-primary' : 'btn-outline'}
            >
              Varian ({variantCount})
            </button>
            <button
              type="button"
              aria-pressed={kindFilter === 'addon'}
              onClick={() => selectKind('addon')}
              className={kindFilter === 'addon' ? 'btn-primary' : 'btn-outline'}
            >
              Tambahan ({addonCount})
            </button>
          </div>
          <label className="relative block">
            <span className="sr-only">Cari grup atau pilihan</span>
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="Cari grup atau pilihan..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              className="input max-w-64 pl-8"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mx-3 mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        {filtered.length === 0 ? (
          <div className="grid place-items-center gap-1 border-t border-slate-100 px-4 py-10 text-center">
            <Icon name="tune" className="!text-[32px] text-slate-300" />
            <p className="font-semibold">{groups.length === 0 ? 'Belum ada grup pilihan' : 'Tidak ada grup yang cocok'}</p>
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">
              {groups.length === 0
                ? 'Buat grup seperti "Ukuran" untuk varian atau "Topping" untuk tambahan, lalu tautkan ke produk.'
                : 'Ubah kata kunci pencarian atau pilih jenis grup lain.'}
            </p>
            {groups.length === 0 && (
              <button type="button" className="btn-primary mt-2" onClick={() => setForm({ group: null })}>
                <Icon name="add" />Tambah Grup
              </button>
            )}
          </div>
        ) : (
          <>
            <Table
              head={['Grup', 'Jenis', 'Pilihan', 'Dipakai Produk', 'Status', 'Aksi']}
              rows={rows.map((g) => {
                const summary = summaryById.get(g.id);
                const usedBy = summary?.usedBy ?? 0;
                const options = summary?.options ?? 0;
                const activeOptions = summary?.activeOptions ?? 0;
                return [
                  <Item key="grup" name={g.name} sub={summary?.rule ?? ''} />,
                  <Badge key="jenis" tone={groupKind(g) === 'variant' ? 'blue' : 'amber'}>{groupKindLabel(g)}</Badge>,
                  options === 0
                    ? <span key="pilihan" className="text-slate-400">Belum ada</span>
                    : (
                      <span key="pilihan" className="tabular-nums">
                        {activeOptions} aktif{options > activeOptions ? ` · ${options - activeOptions} nonaktif` : ''}
                      </span>
                    ),
                  usedBy === 0
                    ? <span key="dipakai" className="text-slate-400">Belum dipakai</span>
                    : <span key="dipakai" className="tabular-nums" title={(productNamesByGroup.get(g.id) ?? []).join(', ')}>{usedBy} produk</span>,
                  <Badge key="status" tone={g.active ? 'green' : 'gray'}>{g.active ? 'Aktif' : 'Nonaktif'}</Badge>,
                  <div key="aksi" className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Kelola pilihan ${g.name}`}
                      title="Kelola pilihan"
                      onClick={() => setOptionsGroupId(g.id)}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="tune" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Ubah ${g.name}`}
                      title="Ubah grup"
                      onClick={() => setForm({ group: g })}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      aria-label={g.active ? `Nonaktifkan ${g.name}` : `Aktifkan ${g.name}`}
                      title={g.active ? 'Nonaktifkan' : 'Aktifkan'}
                      onClick={() => toggleActive(g)}
                      disabled={busyId === g.id}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Icon name={g.active ? 'delete' : 'restore'} />
                    </button>
                  </div>,
                ];
              })}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500">
              <span>Menampilkan {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} dari {filtered.length} grup</span>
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

      {form && <GroupForm group={form.group} onClose={() => setForm(null)} />}
      {optionsGroup && (
        <ModifierManager
          group={optionsGroup}
          modifiers={modifiers.filter((m) => m.group_id === optionsGroup.id)}
          onClose={() => setOptionsGroupId(null)}
        />
      )}
    </>
  );
}
