import { readFileSync } from 'node:fs';
import { mapTables, type RawTables } from '@/lib/ar/map';
import type { ArData } from '@/lib/ar/types';

/** The sample data as saved by scripts/snapshot.ts, converted exactly as the loader does. */
export function loadFixture(): ArData {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/sample.json', import.meta.url), 'utf8')) as RawTables;
  return mapTables(raw);
}

export function invoiceByNo(data: ArData, no: string) {
  const i = data.invoices.find((x) => x.invoiceNo === no);
  if (!i) throw new Error(`No invoice ${no} in fixture`);
  return i;
}

export function customerByCode(data: ArData, code: string) {
  const c = data.customers.find((x) => x.code === code);
  if (!c) throw new Error(`No customer ${code} in fixture`);
  return c;
}

/** Rupees to paise, for readable expectations. */
export const rs = (rupees: number) => Math.round(rupees * 100);
