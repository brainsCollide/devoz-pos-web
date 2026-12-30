import { test } from 'node:test'; import assert from 'node:assert/strict';
import React, { createElement } from 'react';
// @ts-expect-error react-dom/server tidak membawa deklarasi tipe di proyek ini
import { renderToStaticMarkup } from 'react-dom/server';
import { readFile } from 'node:fs/promises';
import { EmptyState, ErrorState } from '../components/ui.tsx';
import PageLoading from '../components/PageLoading.tsx';

test('state bersama empty, loading, dan error punya teks dan peran aksesibilitas', () => {
  // tsconfig Next memakai JSX preserve; saat dijalankan lewat tsx, komponen memakai React global
  (globalThis as { React?: typeof React }).React = React;
  const empty = renderToStaticMarkup(createElement(EmptyState, {
    icon: 'inventory_2',
    title: 'Belum ada bahan baku',
    desc: 'Tambahkan bahan pertama agar stok bisa dicatat.',
  }));
  assert.match(empty, /Belum ada bahan baku/);
  assert.match(empty, /Tambahkan bahan pertama/);

  const loading = renderToStaticMarkup(createElement(PageLoading, {}));
  assert.match(loading, /role="status"/);
  assert.match(loading, /aria-busy="true"/);
  assert.match(loading, /Memuat halaman/);

  const error = renderToStaticMarkup(createElement(ErrorState, {
    title: 'Gagal memuat data',
    message: 'Terjadi kendala saat mengambil data.',
    onRetry: () => {},
  }));
  assert.match(error, /role="alert"/);
  assert.match(error, /Gagal memuat data/);
  assert.match(error, /Coba Lagi/);
});

test('loading dan error boundary tersedia untuk halaman auth dan seluruh dashboard', async () => {
  const files = [
    'app/loading.tsx',
    'app/error.tsx',
    'app/(dashboard)/loading.tsx',
    'app/(dashboard)/error.tsx',
  ];
  for (const file of files) {
    const src = await readFile(file, 'utf8');
    assert.ok(src.length > 0, `${file} harus berisi komponen state`);
  }
  const dashboardPages = [
    'app/(dashboard)/page.tsx',
    'app/(dashboard)/produk/page.tsx',
    'app/(dashboard)/varian/page.tsx',
    'app/(dashboard)/inventori/page.tsx',
    'app/(dashboard)/meja/page.tsx',
    'app/(dashboard)/karyawan/page.tsx',
    'app/(dashboard)/laporan/page.tsx',
    'app/(dashboard)/perlu-ditinjau/page.tsx',
    'app/(dashboard)/pengaturan/page.tsx',
    'app/login/page.tsx',
    'app/register/page.tsx',
  ];
  for (const file of dashboardPages) {
    const src = await readFile(file, 'utf8');
    assert.match(src, /export default/, `${file} harus menjadi halaman`);
  }
});
