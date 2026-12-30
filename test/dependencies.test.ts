import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));

type Ver = [number, number, number];
const parse = (v: string): Ver => {
  const [major, minor, patch] = v.replace(/^[\^~]/, '').split('-')[0].split('.').map(Number);
  return [major, minor, patch];
};
const atLeast = (actual: string, min: Ver) => {
  const a = parse(actual);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== min[i]) return a[i] > min[i];
  }
  return true;
};
const locked = (name: string) => {
  const entry = lock.packages[`node_modules/${name}`];
  assert.ok(entry, `${name} tidak ada di package-lock.json`);
  return entry.version as string;
};
const assertSafe = (label: string, version: string, min: Ver) =>
  assert.ok(atLeast(version, min), `${label} ${version} masih di bawah versi aman ${min.join('.')}`);

test('dependensi: versi terkunci memuat perbaikan celah npm audit', () => {
  assertSafe('next', locked('next'), [15, 5, 31]);
  assertSafe('@vercel/blob', locked('@vercel/blob'), [3, 0, 1]);
  assertSafe('sharp', locked('sharp'), [0, 35, 6]);
  assertSafe('tsx', locked('tsx'), [4, 23, 18]);
  assertSafe('esbuild', locked('esbuild'), [0, 25, 0]);

  const postcssKeys = Object.keys(lock.packages).filter((k) => /(^|\/)node_modules\/postcss$/.test(k));
  assert.ok(postcssKeys.length > 0, 'postcss tidak ditemukan di package-lock.json');
  for (const k of postcssKeys) assertSafe(k, lock.packages[k].version, [8, 5, 23]);

  assertSafe('package.json dependencies.next', pkg.dependencies.next, [15, 5, 31]);
  assertSafe('package.json dependencies.@vercel/blob', pkg.dependencies['@vercel/blob'], [3, 0, 1]);
  assertSafe('package.json devDependencies.postcss', pkg.devDependencies.postcss, [8, 5, 23]);
  assert.ok(pkg.overrides?.postcss, 'override postcss harus ada agar salinan nested Next ikut aman');
});
