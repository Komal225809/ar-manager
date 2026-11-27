import { isValidIsoDate } from './ar/dates';

type Params = Record<string, string | number | null | undefined>;

/**
 * Builds an app URL that keeps the as-at date. `keepAsOf` is the `?asof=` the user chose
 * (null when they are on the default "today", so bookmarks of plain links stay "today").
 */
export function href(path: string, keepAsOf: string | null, params: Params = {}): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== '') sp.set(k, String(v));
  }
  if (keepAsOf && isValidIsoDate(keepAsOf)) sp.set('asof', keepAsOf);
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}
