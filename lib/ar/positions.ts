import { daysBetween } from './dates';
import type { ArData, Customer, Invoice, IsoDate, Paise, Receipt } from './types';

export const BUCKETS = ['Not due', '1-30', '31-60', '61-90', '91-180', 'Over 180'] as const;
export type Bucket = (typeof BUCKETS)[number];
export type BucketAmounts = Record<Bucket, Paise>;

export type InvoiceStatus = 'Paid' | 'Due' | 'Overdue';

export interface InvoicePosition {
  invoice: Invoice;
  received: Paise;
  credited: Paise;
  outstanding: Paise;
  daysPastDue: number;
  status: InvoiceStatus;
  isPartPaid: boolean;
  bucket: Bucket | null;
}

export interface ReceiptPosition {
  receipt: Receipt;
  settlement: Paise;
  allocated: Paise;
  unapplied: Paise;
}

export interface CustomerPosition {
  customer: Customer;
  buckets: BucketAmounts;
  outstanding: Paise;
  unapplied: Paise;
  netBalance: Paise;
  overdue: Paise;
  overdueInvoices: number;
  overLimit: boolean;
  /** Net balance as a percentage of the credit limit, or null when the limit is zero. */
  creditUsedPct: number | null;
}

export const emptyBuckets = (): BucketAmounts =>
  Object.fromEntries(BUCKETS.map((b) => [b, 0])) as BucketAmounts;

/** R12: ageing bucket by days past due (from the due date, not the invoice date). */
export function bucketFor(daysPastDue: number): Bucket {
  if (daysPastDue <= 0) return 'Not due';
  if (daysPastDue <= 30) return '1-30';
  if (daysPastDue <= 60) return '31-60';
  if (daysPastDue <= 90) return '61-90';
  if (daysPastDue <= 180) return '91-180';
  return 'Over 180';
}

/** R5: a receipt settles invoices with bank amount + TDS. */
export const settlementValue = (r: Receipt): Paise => r.bankAmount + r.tdsAmount;

/** R11 + R12: the position of every live (not cancelled) invoice dated on or before asOf. */
export function invoicePositions(data: ArData, asOf: IsoDate): InvoicePosition[] {
  const received = new Map<number, Paise>();
  for (const a of data.allocations) {
    if (a.allocationDate <= asOf) received.set(a.invoiceId, (received.get(a.invoiceId) ?? 0) + a.amount);
  }
  const credited = new Map<number, Paise>();
  for (const c of data.creditNotes) {
    if (c.creditNoteDate <= asOf) credited.set(c.invoiceId, (credited.get(c.invoiceId) ?? 0) + c.total);
  }
  return data.invoices
    .filter((i) => !i.isCancelled && i.invoiceDate <= asOf)
    .map((i) => {
      const rec = received.get(i.id) ?? 0;
      const cred = credited.get(i.id) ?? 0;
      const outstanding = i.total - rec - cred;
      const daysPastDue = daysBetween(i.dueDate, asOf);
      return {
        invoice: i,
        received: rec,
        credited: cred,
        outstanding,
        daysPastDue,
        status: outstanding === 0 ? 'Paid' : daysPastDue >= 1 ? 'Overdue' : 'Due',
        isPartPaid: outstanding > 0 && rec + cred > 0,
        bucket: outstanding > 0 ? bucketFor(daysPastDue) : null,
      };
    });
}

/** Every receipt dated on or before asOf, with what has been allocated from it by asOf. */
export function receiptPositions(data: ArData, asOf: IsoDate): ReceiptPosition[] {
  const allocated = new Map<number, Paise>();
  for (const a of data.allocations) {
    if (a.allocationDate <= asOf) allocated.set(a.receiptId, (allocated.get(a.receiptId) ?? 0) + a.amount);
  }
  return data.receipts
    .filter((r) => r.receiptDate <= asOf)
    .map((r) => {
      const settlement = settlementValue(r);
      const alloc = allocated.get(r.id) ?? 0;
      return { receipt: r, settlement, allocated: alloc, unapplied: settlement - alloc };
    });
}

/** R13: one entry per customer, built by adding up invoice and receipt positions. */
export function customerPositions(data: ArData, asOf: IsoDate): CustomerPosition[] {
  const invs = invoicePositions(data, asOf);
  const rcts = receiptPositions(data, asOf);
  return data.customers.map((customer) => {
    const buckets = emptyBuckets();
    let outstanding = 0;
    let overdueInvoices = 0;
    for (const p of invs) {
      if (p.invoice.customerId !== customer.id) continue;
      outstanding += p.outstanding;
      if (p.bucket) buckets[p.bucket] += p.outstanding;
      if (p.status === 'Overdue') overdueInvoices++;
    }
    let unapplied = 0;
    for (const r of rcts) if (r.receipt.customerId === customer.id) unapplied += r.unapplied;
    const netBalance = outstanding - unapplied;
    return {
      customer,
      buckets,
      outstanding,
      unapplied,
      netBalance,
      overdue: outstanding - buckets['Not due'],
      overdueInvoices,
      overLimit: netBalance > customer.creditLimit,
      creditUsedPct: customer.creditLimit > 0 ? (netBalance / customer.creditLimit) * 100 : null,
    };
  });
}

export function customerPosition(data: ArData, customerId: number, asOf: IsoDate): CustomerPosition | undefined {
  return customerPositions(data, asOf).find((p) => p.customer.id === customerId);
}

/**
 * R14: the customer's balance worked out from the documents alone:
 * invoices − credit notes − receipt settlement values, all dated on or before asOf.
 */
export function balanceByDocuments(data: ArData, customerId: number, asOf: IsoDate): Paise {
  const invoiceIds = new Set<number>();
  let balance = 0;
  for (const i of data.invoices) {
    if (i.customerId !== customerId) continue;
    invoiceIds.add(i.id);
    if (!i.isCancelled && i.invoiceDate <= asOf) balance += i.total;
  }
  for (const c of data.creditNotes) {
    if (invoiceIds.has(c.invoiceId) && c.creditNoteDate <= asOf) balance -= c.total;
  }
  for (const r of data.receipts) {
    if (r.customerId === customerId && r.receiptDate <= asOf) balance -= settlementValue(r);
  }
  return balance;
}

export interface BalanceDifference {
  customerId: number;
  code: string;
  netBalance: Paise;
  byDocuments: Paise;
  difference: Paise;
}

/** R14 control check: the customers whose R13 net balance differs from the R14 formula. Must be empty. */
export function balanceCheck(data: ArData, asOf: IsoDate): BalanceDifference[] {
  const out: BalanceDifference[] = [];
  for (const p of customerPositions(data, asOf)) {
    const byDocuments = balanceByDocuments(data, p.customer.id, asOf);
    if (byDocuments !== p.netBalance) {
      out.push({
        customerId: p.customer.id,
        code: p.customer.code,
        netBalance: p.netBalance,
        byDocuments,
        difference: p.netBalance - byDocuments,
      });
    }
  }
  return out;
}

export interface PositionTotals {
  total: Paise;
  received: Paise;
  credited: Paise;
  outstanding: Paise;
}

/** The totals row of an invoice list. */
export function sumInvoicePositions(rows: InvoicePosition[]): PositionTotals {
  const t = { total: 0, received: 0, credited: 0, outstanding: 0 };
  for (const r of rows) {
    t.total += r.invoice.total;
    t.received += r.received;
    t.credited += r.credited;
    t.outstanding += r.outstanding;
  }
  return t;
}

export interface CustomerTotals {
  buckets: BucketAmounts;
  outstanding: Paise;
  unapplied: Paise;
  netBalance: Paise;
  overdue: Paise;
}

/** The totals row of an ageing-by-customer table. */
export function sumCustomerPositions(rows: CustomerPosition[]): CustomerTotals {
  const t: CustomerTotals = { buckets: emptyBuckets(), outstanding: 0, unapplied: 0, netBalance: 0, overdue: 0 };
  for (const r of rows) {
    for (const b of BUCKETS) t.buckets[b] += r.buckets[b];
    t.outstanding += r.outstanding;
    t.unapplied += r.unapplied;
    t.netBalance += r.netBalance;
    t.overdue += r.overdue;
  }
  return t;
}
