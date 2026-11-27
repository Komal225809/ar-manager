import { isValidIsoDate } from './ar/dates';
import type { IsoDate } from './ar/types';

/**
 * Today in India as 'YYYY-MM-DD'. Vercel runs in UTC, so the server's own date would still be
 * "yesterday" between midnight and 05:30 IST.
 */
export function todayInIndia(now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** The as-at date from `?asof=`. Anything missing or invalid falls back to today in India. */
export function parseAsOf(value: string | string[] | undefined | null, now: Date = new Date()): IsoDate {
  const v = Array.isArray(value) ? value[0] : value;
  return isValidIsoDate(v) ? v : todayInIndia(now);
}

/** A single string query parameter ('' when missing). */
export function param(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}
