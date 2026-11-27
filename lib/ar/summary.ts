import { addDays } from './dates';
import { roundHalfUp } from './gst';
import { invoicePositions, receiptPositions } from './positions';
import type { ArData, IsoDate, Paise } from './types';

/** Days in the DSO window (D−89 … D). */
export const DSO_WINDOW_DAYS = 90;

/**
 * R17: DSO = Σ invoice outstanding (before unapplied credit) ÷ S × 90, to the nearest whole day.
 * S = invoice totals − credit-note totals dated D−89 … D. Returns null when S is zero
 * (and, as an assumption, when it is negative, where DSO has no meaning).
 */
export function dso(data: ArData, asOf: IsoDate): number | null {
  const outstanding = invoicePositions(data, asOf).reduce((s, p) => s + p.outstanding, 0);
  const sales = salesInWindow(data, asOf);
  if (sales <= 0) return null;
  return roundHalfUp(outstanding * DSO_WINDOW_DAYS, sales);
}

/** S in R17. */
export function salesInWindow(data: ArData, asOf: IsoDate): Paise {
  const start = addDays(asOf, -(DSO_WINDOW_DAYS - 1));
  const inWindow = (d: IsoDate) => d >= start && d <= asOf;
  let s = 0;
  for (const i of data.invoices) if (!i.isCancelled && inWindow(i.invoiceDate)) s += i.total;
  for (const c of data.creditNotes) if (inWindow(c.creditNoteDate)) s -= c.total;
  return s;
}

export interface Summary {
  outstanding: Paise;
  unapplied: Paise;
  netReceivable: Paise;
  overdue: Paise;
  /** Overdue as a percentage of total outstanding, or null when nothing is outstanding. */
  overduePct: number | null;
  dso: number | null;
  overdueInvoices: number;
}

/** The headline figures for the home screen, as at asOf. */
export function summary(data: ArData, asOf: IsoDate): Summary {
  let outstanding = 0;
  let notDue = 0;
  let overdueInvoices = 0;
  for (const p of invoicePositions(data, asOf)) {
    outstanding += p.outstanding;
    if (p.bucket === 'Not due') notDue += p.outstanding;
    if (p.status === 'Overdue') overdueInvoices++;
  }
  const unapplied = receiptPositions(data, asOf).reduce((s, r) => s + r.unapplied, 0);
  const overdue = outstanding - notDue;
  return {
    outstanding,
    unapplied,
    netReceivable: outstanding - unapplied,
    overdue,
    overduePct: outstanding > 0 ? (overdue / outstanding) * 100 : null,
    dso: dso(data, asOf),
    overdueInvoices,
  };
}
