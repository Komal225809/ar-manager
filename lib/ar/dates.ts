import type { IsoDate } from './types';

/**
 * Date helpers that work on 'YYYY-MM-DD' strings only. They use Date.UTC, so results never
 * depend on the time zone of the machine. 'YYYY-MM-DD' strings compare correctly as text,
 * so `a <= asOf` is the as-at rule (R10).
 */

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(s: unknown): s is IsoDate {
  if (typeof s !== 'string') return false;
  const m = ISO_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function utc(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from one date to another (to − from). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** The date n calendar days after (or before, if negative) the given date. */
export function addDays(date: IsoDate, n: number): IsoDate {
  return new Date(utc(date) + n * 86_400_000).toISOString().slice(0, 10);
}

/** R2: due date = invoice date + credit days, in calendar days. */
export function dueDate(invoiceDate: IsoDate, creditDays: number): IsoDate {
  return addDays(invoiceDate, creditDays);
}

/** Start year of the Indian financial year (April to March) containing the date. */
function fyStartYear(date: IsoDate): number {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  return m >= 4 ? y : y - 1;
}

/** R4: the financial-year label used in document numbers, e.g. '26-27' for 2026-04-05. */
export function fyLabel(date: IsoDate): string {
  const start = fyStartYear(date);
  const two = (n: number) => String(n % 100).padStart(2, '0');
  return `${two(start)}-${two(start + 1)}`;
}

/** 1 April of the financial year containing the date. */
export function fyStart(date: IsoDate): IsoDate {
  return `${fyStartYear(date)}-04-01`;
}

export function maxDate(a: IsoDate, b: IsoDate): IsoDate {
  return a >= b ? a : b;
}

export function minDate(a: IsoDate, b: IsoDate): IsoDate {
  return a <= b ? a : b;
}
