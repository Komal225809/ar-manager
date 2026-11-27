import { fyLabel } from './dates';
import type { IsoDate } from './types';

/** R4: document number series. Numbers restart each 1 April and are never reused. */
export type Series = 'invoice' | 'creditNote' | 'receipt';

const FORMAT: Record<Series, { prefix: (fy: string) => string; width: number }> = {
  invoice: { prefix: (fy) => `BWA/${fy}/`, width: 4 },
  creditNote: { prefix: (fy) => `BWA/CN/${fy}/`, width: 3 },
  receipt: { prefix: (fy) => `RCT/${fy}/`, width: 4 },
};

/** GST Rule 46: an invoice number may be at most 16 characters. */
export const MAX_INVOICE_NO_LENGTH = 16;

/** Only the document numbers are needed, so the browser can preview the next number too. */
export interface NumberSource {
  invoices: { invoiceNo: string }[];
  creditNotes: { creditNoteNo: string }[];
  receipts: { receiptNo: string }[];
}

function existingNumbers(series: Series, data: NumberSource): string[] {
  if (series === 'invoice') return data.invoices.map((i) => i.invoiceNo);
  if (series === 'creditNote') return data.creditNotes.map((c) => c.creditNoteNo);
  return data.receipts.map((r) => r.receiptNo);
}

/**
 * The next number in a series for a document dated `date`: one more than the highest number
 * already used in that financial year (cancelled invoices included, so none is ever reused).
 */
export function nextNumber(series: Series, data: NumberSource, date: IsoDate): string {
  const { prefix, width } = FORMAT[series];
  const p = prefix(fyLabel(date));
  let max = 0;
  for (const no of existingNumbers(series, data)) {
    if (!no.startsWith(p)) continue;
    const rest = no.slice(p.length);
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  return p + String(max + 1).padStart(width, '0');
}
