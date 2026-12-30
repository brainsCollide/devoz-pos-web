import { test } from 'node:test'; import assert from 'node:assert/strict';
import { buildNotifications } from '../lib/notifications.ts';

test('notifikasi dihitung dari stok menipis dan catatan perlu ditinjau', () => {
  const ingredients = [
    { active: true, stock: 0, min_qty: 5 },
    { active: true, stock: 5, min_qty: 5 },
    { active: true, stock: 6, min_qty: 5 },
    { active: false, stock: 0, min_qty: 5 },
  ];
  const reviews = { payments: [{ id: 'p1' }, { id: 'p2' }], orders: [{ id: 'o1' }] };
  const summary = buildNotifications(ingredients as any, reviews as any);
  assert.equal(summary.lowStock, 2);
  assert.equal(summary.reviews, 3);
  assert.equal(summary.total, 5);
  assert.deepEqual(summary.items.map((i) => [i.key, i.count, i.href]), [
    ['low-stock', 2, '/inventori'],
    ['reviews', 3, '/perlu-ditinjau'],
  ]);

  const empty = buildNotifications(null, null);
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.items.map((i) => i.count), [0, 0]);
  assert.equal(buildNotifications([], { payments: [], orders: [] }).total, 0);
});
