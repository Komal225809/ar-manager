import type { Invoice, Paise } from './types';

/** The seller's state. Customers in the same state are charged CGST + SGST; others IGST (R3). */
export const SELLER_STATE = 'Maharashtra';
export const DEFAULT_GST_RATE_PCT = 18;
/** Rates offered on the invoice form. R3 says the rate is 18%, so it is the default. */
export const GST_RATES = [18, 12, 5, 28, 0] as const;

export interface GstSplit {
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
}

/** Integer division of non-negative n by positive d, rounding halves up. Exact for safe integers. */
export function roundHalfUp(n: number, d: number): number {
  if (n < 0) return -roundHalfUp(-n, d);
  return Math.floor((2 * n + d) / (2 * d));
}

/** A percentage as whole hundredths of a percent (18 → 1800), so the maths stays in integers. */
export const toBasisPoints = (pct: number): number => Math.round(pct * 100);

export function isIntraState(state: string): boolean {
  return state.trim().toLowerCase() === SELLER_STATE.toLowerCase();
}

/**
 * R3: GST on a taxable value. Intra-state: CGST and SGST at half the rate each; otherwise IGST
 * at the full rate. Each component is rounded to the paisa, halves up.
 */
export function gstSplit(state: string, taxable: Paise, ratePct: number): GstSplit {
  return splitFor(isIntraState(state), taxable, ratePct);
}

function splitFor(intra: boolean, taxable: Paise, ratePct: number): GstSplit {
  const bp = toBasisPoints(ratePct);
  if (intra) {
    const half = roundHalfUp(taxable * bp, 20_000);
    return { cgst: half, sgst: half, igst: 0 };
  }
  return { cgst: 0, sgst: 0, igst: roundHalfUp(taxable * bp, 10_000) };
}

export const gstTotal = (taxable: Paise, g: GstSplit): Paise => taxable + g.cgst + g.sgst + g.igst;

/**
 * R7: GST on a credit note uses the invoice's rate and split. The split follows how the invoice
 * was taxed; only when the invoice carries no GST at all does it fall back to the customer's state.
 */
export function creditNoteGst(invoice: Invoice, customerState: string, taxable: Paise): GstSplit & { total: Paise } {
  const intra =
    invoice.cgst > 0 || invoice.sgst > 0 ? true : invoice.igst > 0 ? false : isIntraState(customerState);
  const g = splitFor(intra, taxable, invoice.gstRatePct);
  return { ...g, total: gstTotal(taxable, g) };
}
