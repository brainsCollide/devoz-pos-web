import type { ModifierGroup, ModifierGroupKind, ProductGroup } from './dashboard-types';

type GroupRule = Pick<ModifierGroup, 'min_select' | 'max_select'>;

// Sesuai model data: varian = grup wajib tepat 1 pilihan, sisanya tambahan.
export function groupKind(group: GroupRule): ModifierGroupKind {
  return group.min_select === 1 && group.max_select === 1 ? 'variant' : 'addon';
}

export function groupKindLabel(group: GroupRule): string {
  return groupKind(group) === 'variant' ? 'Varian' : 'Tambahan';
}

export function groupRuleText(group: GroupRule): string {
  const { min_select: min, max_select: max } = group;
  if (min === 1 && max === 1) return 'Wajib pilih tepat 1';
  if (min === 0 && max === 1) return 'Opsional, maks. 1 pilihan';
  if (min === 0) return `Opsional, maks. ${max} pilihan`;
  if (min === max) return `Wajib pilih ${min}`;
  return `Wajib pilih ${min}–${max}`;
}

export type GroupSummary = {
  id: string;
  kind: ModifierGroupKind;
  rule: string;
  options: number;
  activeOptions: number;
  usedBy: number;
};

export function summarizeGroups(
  groups: ModifierGroup[],
  modifiers: { group_id: string; active: boolean }[],
  productGroups: Pick<ProductGroup, 'group_id'>[],
): GroupSummary[] {
  const optionCount = new Map<string, { options: number; activeOptions: number }>();
  for (const m of modifiers) {
    const entry = optionCount.get(m.group_id) ?? { options: 0, activeOptions: 0 };
    entry.options += 1;
    if (m.active) entry.activeOptions += 1;
    optionCount.set(m.group_id, entry);
  }
  const usedBy = new Map<string, number>();
  for (const pg of productGroups) usedBy.set(pg.group_id, (usedBy.get(pg.group_id) ?? 0) + 1);

  return groups.map((g) => ({
    id: g.id,
    kind: groupKind(g),
    rule: groupRuleText(g),
    options: optionCount.get(g.id)?.options ?? 0,
    activeOptions: optionCount.get(g.id)?.activeOptions ?? 0,
    usedBy: usedBy.get(g.id) ?? 0,
  }));
}
