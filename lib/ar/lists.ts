import { daysBetween } from './dates';
import {
  customerPositions, invoicePositions, type Bucket, type CustomerPosition, type InvoiceStatus,
} from './positions';
import type { ArData, Customer, Invoice, IsoDate, Paise } from './types';

/**
 * The rows behind the invoice and customer lists, shared by the screens and the CSV exports so
 * they always agree. Filtering and sorting only; every amount comes from positions.ts.
 */

export type ListStatus = InvoiceStatus | 'Cancelled';

export interface InvoiceRow {
  invoice: Invoice;
  customer: Customer;
  status: ListStatus;
  received: Paise;
  credited: Paise;
  outstanding: Paise;
  daysPastDue: number;
  /** Days late, only for overdue invoices. */
  daysLate: number | null;
  isPartPaid: boolean;
  bucket: Bucket | null;
}

/** Every invoice dated on or before asOf, cancelled ones included (status Cancelled, no amounts). */
export function invoiceRows(data: ArData, asOf: IsoDate): InvoiceRow[] {
  const pos = new Map(invoicePositions(data, asOf).map((p) => [p.invoice.id, p]));
  const cust = new Map(data.customers.map((c) => [c.id, c]));
  return data.invoices
    .filter((i) => i.invoiceDate <= asOf)
    .map((invoice) => {
      const p = pos.get(invoice.id);
      const customer = cust.get(invoice.customerId)!;
      if (!p) {
        return {
          invoice, customer, status: 'Cancelled' as const, received: 0, credited: 0, outstanding: 0,
          daysPastDue: daysBetween(invoice.dueDate, asOf), daysLate: null, isPartPaid: false, bucket: null,
        };
      }
      return {
        invoice, customer, status: p.status, received: p.received, credited: p.credited,
        outstanding: p.outstanding, daysPastDue: p.daysPastDue,
        daysLate: p.status === 'Overdue' ? p.daysPastDue : null, isPartPaid: p.isPartPaid, bucket: p.bucket,
      };
    });
}

export const INVOICE_STATUS_FILTERS = ['Open', 'Due', 'Overdue', 'Paid', 'Cancelled'] as const;
export type InvoiceStatusFilter = (typeof INVOICE_STATUS_FILTERS)[number];

export interface InvoiceFilters {
  q?: string;
  customerId?: number | null;
  status?: InvoiceStatusFilter | '';
  disputed?: 'yes' | 'no' | '';
  from?: IsoDate | '';
  to?: IsoDate | '';
  bucket?: Bucket | '';
}

export function filterInvoiceRows(rows: InvoiceRow[], f: InvoiceFilters): InvoiceRow[] {
  const q = (f.q ?? '').trim().toLowerCase();
  return rows.filter((r) => {
    if (q && !r.invoice.invoiceNo.toLowerCase().includes(q)) return false;
    if (f.customerId && r.customer.id !== f.customerId) return false;
    if (f.status === 'Open' && !(r.status === 'Due' || r.status === 'Overdue')) return false;
    if (f.status && f.status !== 'Open' && r.status !== f.status) return false;
    if (f.disputed === 'yes' && !r.invoice.isDisputed) return false;
    if (f.disputed === 'no' && r.invoice.isDisputed) return false;
    if (f.from && r.invoice.invoiceDate < f.from) return false;
    if (f.to && r.invoice.invoiceDate > f.to) return false;
    if (f.bucket && r.bucket !== f.bucket) return false;
    return true;
  });
}

export interface InvoiceListTotals {
  count: number;
  total: Paise;
  received: Paise;
  credited: Paise;
  outstanding: Paise;
}

/** The totals row. Cancelled invoices are listed but left out of every total (R8). */
export function invoiceListTotals(rows: InvoiceRow[]): InvoiceListTotals {
  const t = { count: 0, total: 0, received: 0, credited: 0, outstanding: 0 };
  for (const r of rows) {
    if (r.status === 'Cancelled') continue;
    t.count++;
    t.total += r.invoice.total;
    t.received += r.received;
    t.credited += r.credited;
    t.outstanding += r.outstanding;
  }
  return t;
}

export type SortDir = 'asc' | 'desc';

/** Stable sort by a key; strings compare naturally, numbers numerically, nulls last. */
export function sortRows<T>(rows: T[], key: (r: T) => string | number | null, dir: SortDir): T[] {
  const sign = dir === 'desc' ? -1 : 1;
  return rows
    .map((r, i) => ({ r, i, k: key(r) }))
    .sort((a, b) => {
      if (a.k === null && b.k === null) return a.i - b.i;
      if (a.k === null) return 1;
      if (b.k === null) return -1;
      const c = typeof a.k === 'number' && typeof b.k === 'number'
        ? a.k - b.k
        : String(a.k).localeCompare(String(b.k), 'en', { numeric: true });
      return c !== 0 ? sign * c : a.i - b.i;
    })
    .map((x) => x.r);
}

export const INVOICE_SORTS: Record<string, (r: InvoiceRow) => string | number | null> = {
  number: (r) => r.invoice.invoiceNo,
  customer: (r) => r.customer.name,
  date: (r) => r.invoice.invoiceDate,
  due: (r) => r.invoice.dueDate,
  total: (r) => r.invoice.total,
  received: (r) => r.received,
  credited: (r) => r.credited,
  outstanding: (r) => r.outstanding,
  status: (r) => r.status,
  late: (r) => r.daysLate,
};

/** Customer list rows: the R13 position plus search and status filters. */
export interface CustomerFilters {
  q?: string;
  status?: 'active' | 'inactive' | '';
}

export function customerRows(data: ArData, asOf: IsoDate, f: CustomerFilters): CustomerPosition[] {
  const q = (f.q ?? '').trim().toLowerCase();
  return customerPositions(data, asOf).filter(({ customer: c }) => {
    if (f.status === 'active' && !c.isActive) return false;
    if (f.status === 'inactive' && c.isActive) return false;
    if (!q) return true;
    return [c.code, c.name, c.contactPerson, c.email].some((s) => s.toLowerCase().includes(q));
  });
}

export const CUSTOMER_SORTS: Record<string, (r: CustomerPosition) => string | number | null> = {
  code: (r) => r.customer.code,
  name: (r) => r.customer.name,
  location: (r) => `${r.customer.city}, ${r.customer.state}`,
  contact: (r) => r.customer.contactPerson,
  creditDays: (r) => r.customer.creditDays,
  creditLimit: (r) => r.customer.creditLimit,
  balance: (r) => r.netBalance,
  overdue: (r) => r.overdue,
  used: (r) => r.creditUsedPct,
  status: (r) => (r.customer.isActive ? 'Active' : 'Inactive'),
};
