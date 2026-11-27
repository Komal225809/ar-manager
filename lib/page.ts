import { isValidIsoDate } from './ar/dates';
import type { IsoDate } from './ar/types';
import { param, parseAsOf, todayInIndia } from './asof';

export type SearchParams = Record<string, string | string[] | undefined>;

export interface PageContext {
  /** The as-at date every figure on the page uses. */
  asof: IsoDate;
  /** The explicit ?asof= to carry into links, or null when the page is on the default (today). */
  keep: IsoDate | null;
  today: IsoDate;
  sp: SearchParams;
  get: (key: string) => string;
}

/** Reads the page's search params once: the as-at date (R10) and a string getter. */
export async function pageContext(searchParams: Promise<SearchParams>): Promise<PageContext> {
  const sp = await searchParams;
  const raw = param(sp.asof);
  const today = todayInIndia();
  return {
    asof: parseAsOf(raw),
    keep: isValidIsoDate(raw) ? raw : null,
    today,
    sp,
    get: (key) => param(sp[key]).trim(),
  };
}
