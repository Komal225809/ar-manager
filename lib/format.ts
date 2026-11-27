import type { IsoDate, Paise } from './ar/types';

/** R18 formatting helpers. Amounts arrive as whole paise; dates as 'YYYY-MM-DD' strings. */

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** ₹1,23,456.00 (Indian digit grouping). */
export function formatMoney(p: Paise): string {
  return inr.format(p / 100);
}

/** A balance with a Dr (owed to us) or Cr (we owe / credit) suffix. Zero has no suffix. */
export function formatBalance(p: Paise): string {
  if (p === 0) return formatMoney(0);
  return `${formatMoney(Math.abs(p))} ${p > 0 ? 'Dr' : 'Cr'}`;
}

/** '2026-08-31' → '31-Aug-2026', by splitting the string (never via a JS Date). */
export function formatDate(d: IsoDate | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}-${MONTHS[Number(m) - 1]}-${y}`;
}

/** Ageing bucket key ('1-30') to its display label ('1–30'). */
export const bucketLabel = (b: string): string => b.replace('-', '–');

export function formatPct(n: number | null, digits = 0): string {
  return n === null ? '—' : `${n.toFixed(digits)}%`;
}

/** Plain rupees with two decimals, no symbol or grouping: 7080000 → '70800.00'. Exact (integer maths). */
export function rupeesPlain(p: Paise): string {
  const sign = p < 0 ? '-' : '';
  const abs = Math.abs(p);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Paise to the rupee number sent to the database. */
export const toRupees = (p: Paise): number => p / 100;

/**
 * Parses what a user types as an amount in rupees ('1,23,456.5', '₹ 500') into whole paise,
 * without floating-point maths. Returns null if it is not a non-negative amount with at most 2 decimals.
 */
export function parseRupees(input: string | null | undefined): Paise | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[₹,\s]/g, '');
  const m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  const whole = Number(m[1]);
  const frac = Number((m[2] ?? '').padEnd(2, '0'));
  const p = whole * 100 + frac;
  return Number.isSafeInteger(p) ? p : null;
}
