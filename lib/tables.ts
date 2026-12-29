import type { DiningTable } from './dashboard-types';

export const NO_AREA = 'Tanpa Area';

export function areaLabel(area: string): string {
  return area.trim() || NO_AREA;
}

export type AreaSummary = { area: string; label: string; total: number; active: number };

export function summarizeAreas(tables: Pick<DiningTable, 'area' | 'active'>[]): AreaSummary[] {
  const map = new Map<string, AreaSummary>();
  for (const table of tables) {
    const key = table.area.trim();
    const entry = map.get(key) ?? { area: key, label: areaLabel(key), total: 0, active: 0 };
    entry.total += 1;
    if (table.active) entry.active += 1;
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => Number(!b.area) - Number(!a.area) || a.label.localeCompare(b.label, 'id'));
}
