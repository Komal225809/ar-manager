import { fyStart, isValidIsoDate } from './ar/dates';
import type { ArData, Customer, IsoDate } from './ar/types';

/** Resolves ?customer= (a code such as C002, or an id) and the period, defaulting to FY start → as-at. */
export function statementParams(data: ArData, get: (k: string) => string, asof: IsoDate): {
  customer: Customer | null; from: IsoDate; to: IsoDate; error: string | null;
} {
  const raw = get('customer');
  const customer =
    data.customers.find((c) => c.code.toLowerCase() === raw.toLowerCase()) ??
    data.customers.find((c) => String(c.id) === raw) ??
    null;
  const to = isValidIsoDate(get('to')) ? get('to') : asof;
  const from = isValidIsoDate(get('from')) ? get('from') : fyStart(to);
  const error = raw && !customer ? `There is no customer "${raw}".` : from > to ? 'The From date must be on or before the To date.' : null;
  return { customer, from, to, error };
}
