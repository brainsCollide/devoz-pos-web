import { createHash } from 'node:crypto';

/** JSON kanonis: kunci objek diurutkan rekursif agar urutan properti tidak mengubah hash. */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** SHA-256 dari representasi kanonis operasi (id, jenis, dan data). */
export function operationHash(op: { id: string; type: string; data: unknown }): string {
  return createHash('sha256').update(canonicalJson({ id: op.id, type: op.type, data: op.data })).digest('hex');
}
