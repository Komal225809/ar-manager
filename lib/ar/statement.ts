import { addDays } from './dates';
import { balanceByDocuments, customerPosition, emptyBuckets, type BucketAmounts } from './positions';
import type { ArData, IsoDate, Paise } from './types';

export type StatementLineKind = 'Invoice' | 'Credit note' | 'Payment' | 'TDS';

export interface StatementLine {
  date: IsoDate;
  kind: StatementLineKind;
  docNo: string;
  description: string;
  debit: Paise;
  credit: Paise;
  /** Running balance after this line (positive = Dr). */
  balance: Paise;
  invoiceId: number | null;
}

export interface Statement {
  customerId: number;
  from: IsoDate;
  to: IsoDate;
  opening: Paise;
  lines: StatementLine[];
  totalDebit: Paise;
  totalCredit: Paise;
  closing: Paise;
  /** Footer: the closing position by ageing bucket as at `to`, and any unapplied credit. */
  ageing: BucketAmounts;
  unapplied: Paise;
}

/** R15: lines on the same date go invoices, then credit notes, then receipts, then TDS. */
const KIND_ORDER: Record<StatementLineKind, number> = { Invoice: 0, 'Credit note': 1, Payment: 2, TDS: 3 };

/** R15: statement of account for a customer from `from` to `to` (both inclusive). */
export function statement(data: ArData, customerId: number, from: IsoDate, to: IsoDate): Statement {
  const opening = balanceByDocuments(data, customerId, addDays(from, -1));
  const inPeriod = (d: IsoDate) => d >= from && d <= to;
  const invoiceById = new Map(data.invoices.map((i) => [i.id, i]));

  type Draft = Omit<StatementLine, 'balance'>;
  const drafts: Draft[] = [];

  for (const i of data.invoices) {
    if (i.customerId !== customerId || i.isCancelled || !inPeriod(i.invoiceDate)) continue;
    drafts.push({
      date: i.invoiceDate, kind: 'Invoice', docNo: i.invoiceNo, description: i.description,
      debit: i.total, credit: 0, invoiceId: i.id,
    });
  }
  for (const c of data.creditNotes) {
    const inv = invoiceById.get(c.invoiceId);
    if (!inv || inv.customerId !== customerId || !inPeriod(c.creditNoteDate)) continue;
    drafts.push({
      date: c.creditNoteDate, kind: 'Credit note', docNo: c.creditNoteNo,
      description: `Credit note against ${inv.invoiceNo}${c.reason ? `: ${c.reason}` : ''}`,
      debit: 0, credit: c.total, invoiceId: inv.id,
    });
  }
  for (const r of data.receipts) {
    if (r.customerId !== customerId || !inPeriod(r.receiptDate)) continue;
    drafts.push({
      date: r.receiptDate, kind: 'Payment', docNo: r.receiptNo,
      description: `Payment received (${r.mode}${r.reference ? `, ${r.reference}` : ''})`,
      debit: 0, credit: r.bankAmount, invoiceId: null,
    });
    if (r.tdsAmount > 0) {
      drafts.push({
        date: r.receiptDate, kind: 'TDS', docNo: r.receiptNo, description: 'TDS deducted by you',
        debit: 0, credit: r.tdsAmount, invoiceId: null,
      });
    }
  }

  drafts.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.docNo.localeCompare(b.docNo),
  );

  let running = opening;
  let totalDebit = 0;
  let totalCredit = 0;
  const lines = drafts.map((d) => {
    running += d.debit - d.credit;
    totalDebit += d.debit;
    totalCredit += d.credit;
    return { ...d, balance: running };
  });

  const pos = customerPosition(data, customerId, to);
  return {
    customerId, from, to, opening, lines, totalDebit, totalCredit,
    closing: running,
    ageing: pos?.buckets ?? emptyBuckets(),
    unapplied: pos?.unapplied ?? 0,
  };
}
