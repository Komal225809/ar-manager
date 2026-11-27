import 'server-only';
import { db } from '@/lib/db';
import { mapTables, type RawTables } from './map';
import type { ArData } from './types';

const TABLES = ['customers', 'invoices', 'credit_notes', 'receipts', 'allocations', 'notes'] as const;

/**
 * Loads all six tables on every request and converts them to paise.
 * The data set is small, so every figure is calculated in memory by lib/ar.
 */
export async function loadArData(): Promise<ArData> {
  const results = await Promise.all(TABLES.map((t) => db.from(t).select('*').order('id')));
  const raw = {} as RawTables;
  results.forEach((r, i) => {
    if (r.error) throw new Error(`Could not load ${TABLES[i]}: ${r.error.message}`);
    raw[TABLES[i]] = r.data ?? [];
  });
  return mapTables(raw);
}
