import type { Period, PeriodReport, PaymentMethod, Product, Transaction } from './types';

function sameDay(iso: string, ref: Date) {
  const d = new Date(iso);
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth() && d.getDate() === ref.getDate();
}

function offsetDay(ref: Date, days: number) {
  const d = new Date(ref);
  d.setDate(d.getDate() + days);
  return d;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const pct = (value: number, base: number) => (base > 0 ? ((value - base) / base) * 100 : 0);

export function dashboardSummary(transactions: Transaction[], now = new Date()) {
  const today = transactions.filter((t) => t.status === 'paid' && sameDay(t.createdAt, now));
  const yesterday = transactions.filter((t) => t.status === 'paid' && sameDay(t.createdAt, offsetDay(now, -1)));
  const revenue = sum(today.map((t) => t.total));
  const prevRevenue = sum(yesterday.map((t) => t.total));
  return {
    revenue,
    prevRevenue,
    transactions: today.length,
    avg: today.length ? Math.round(revenue / today.length) : 0,
    deltaPct: pct(revenue, prevRevenue),
    openBills: transactions.filter((t) => t.status === 'open').length,
  };
}

const CHART_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

export function hourlySeries(transactions: Transaction[], now = new Date()) {
  const buckets = new Map<number, number>(CHART_HOURS.map((h) => [h, 0]));
  for (const t of transactions) {
    if (t.status !== 'paid' || !sameDay(t.createdAt, now)) continue;
    const hour = new Date(t.createdAt).getHours();
    if (buckets.has(hour)) buckets.set(hour, (buckets.get(hour) ?? 0) + t.total);
  }
  return CHART_HOURS.map((hour) => ({ label: String(hour).padStart(2, '0'), value: buckets.get(hour) ?? 0 }));
}

export function topProducts(transactions: Transaction[], limit = 5) {
  const map = new Map<string, { productId: string; name: string; qty: number; revenue: number }>();
  for (const t of transactions) {
    if (t.status !== 'paid') continue;
    for (const item of t.items) {
      const row = map.get(item.productId) ?? { productId: item.productId, name: item.name, qty: 0, revenue: 0 };
      row.qty += item.qty;
      row.revenue += item.price * item.qty;
      map.set(item.productId, row);
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, limit);
}

export function methodBreakdown(transactions: Transaction[]) {
  const methods: PaymentMethod[] = ['cash', 'qris', 'transfer'];
  return methods.map((method) => {
    const rows = transactions.filter((t) => t.status === 'paid' && t.payments.some((p) => p.method === method));
    const amount = sum(
      rows.flatMap((t) => t.payments.filter((p) => p.method === method).map((p) => p.amount)),
    );
    return { method, amount, count: rows.length };
  });
}

export function categoryBreakdown(transactions: Transaction[], products: Product[]) {
  const categoryOf = new Map(products.map((p) => [p.id, p.categoryId]));
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.status !== 'paid') continue;
    for (const item of t.items) {
      const categoryId = categoryOf.get(item.productId) ?? 'lainnya';
      map.set(categoryId, (map.get(categoryId) ?? 0) + item.price * item.qty);
    }
  }
  return [...map.entries()]
    .map(([categoryId, amount]) => ({ categoryId, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function buildReport(period: Period, transactions: Transaction[], products: Product[], now = new Date()): PeriodReport {
  const today = transactions.filter((t) => t.status === 'paid' && sameDay(t.createdAt, now));
  const todayRevenue = sum(today.map((t) => t.total));
  const baseSeries = hourlySeries(transactions, now);
  const baseTop = topProducts(today, 5);
  const baseMethods = methodBreakdown(today);
  const baseCategories = categoryBreakdown(today, products);

  if (period === 'day') {
    const prev = sum(
      transactions.filter((t) => t.status === 'paid' && sameDay(t.createdAt, offsetDay(now, -1))).map((t) => t.total),
    );
    return {
      period,
      label: 'Hari ini',
      rangeLabel: now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
      revenue: todayRevenue,
      transactions: today.length,
      avg: today.length ? Math.round(todayRevenue / today.length) : 0,
      deltaPct: pct(todayRevenue, prev),
      series: baseSeries,
      seriesCaption: 'Penjualan per jam',
      byMethod: baseMethods,
      byCategory: baseCategories,
      topProducts: baseTop,
    };
  }

  // Minggu & bulan memakai pola mock yang diskalakan dari angka hari ini agar tetap realistis.
  const isWeek = period === 'week';
  const factors = isWeek
    ? [0.82, 0.94, 1.08, 1.02, 1.31, 1.18]
    : [22.4, 25.1, 27.6, 17.9];
  const series = isWeek
    ? [
        ...factors.map((factor, i) => {
          const d = offsetDay(now, -6 + i);
          return { label: d.toLocaleDateString('id-ID', { weekday: 'short' }), value: Math.round(todayRevenue * factor) };
        }),
        { label: 'Hari ini', value: todayRevenue },
      ]
    : [
        ...factors.map((factor, i) => ({ label: `Minggu ${i + 1}`, value: Math.round(todayRevenue * factor) })),
        { label: 'Minggu ini', value: todayRevenue },
      ];
  const revenue = sum(series.map((s) => s.value));
  const scale = todayRevenue > 0 ? revenue / todayRevenue : 0;
  const countScale = isWeek ? 5.8 : 25.4;
  const txCount = Math.max(1, Math.round(today.length * countScale));

  const mix = (rows: { method: PaymentMethod; amount: number; count: number }[]) => {
    const fallback: { method: PaymentMethod; ratio: number }[] = [
      { method: 'cash', ratio: 0.36 },
      { method: 'qris', ratio: 0.44 },
      { method: 'transfer', ratio: 0.2 },
    ];
    if (sum(rows.map((r) => r.amount)) === 0) {
      return fallback.map(({ method, ratio }) => ({
        method,
        amount: Math.round(revenue * ratio),
        count: Math.max(1, Math.round(txCount * ratio)),
      }));
    }
    return rows.map((row) => ({
      ...row,
      amount: Math.round(row.amount * scale),
      count: Math.max(1, Math.round(row.count * countScale)),
    }));
  };

  const methods = mix(baseMethods);
  const categories =
    baseCategories.length > 0
      ? baseCategories.map((c) => ({ ...c, amount: Math.round(c.amount * scale) }))
      : products
          .reduce<{ categoryId: string; weight: number }[]>((acc, p) => {
            const found = acc.find((a) => a.categoryId === p.categoryId);
            if (found) found.weight += p.price;
            else acc.push({ categoryId: p.categoryId, weight: p.price });
            return acc;
          }, [])
          .sort((a, b) => b.weight - a.weight)
          .slice(0, 4)
          .map((c, i) => ({ categoryId: c.categoryId, amount: Math.round(revenue * [0.34, 0.27, 0.22, 0.17][i]) }));

  return {
    period,
    label: isWeek ? 'Minggu ini' : 'Bulan ini',
    rangeLabel: isWeek
      ? `${offsetDay(now, -6).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} – ${now.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`
      : now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }),
    revenue,
    transactions: txCount,
    avg: Math.round(revenue / txCount),
    deltaPct: isWeek ? 8.6 : 14.2,
    series,
    seriesCaption: isWeek ? 'Penjualan 7 hari terakhir' : 'Penjualan per minggu',
    byMethod: methods,
    byCategory: categories,
    topProducts: baseTop.map((p) => ({
      ...p,
      qty: Math.round(p.qty * countScale),
      revenue: Math.round(p.revenue * scale),
    })),
  };
}
