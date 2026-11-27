import { formatDate, formatMoney } from '../format';
import { creditNoteGst, gstSplit, gstTotal, roundHalfUp, toBasisPoints, type GstSplit } from './gst';
import { MAX_INVOICE_NO_LENGTH } from './numbering';
import { customerPosition, settlementValue } from './positions';
import type { ArData, Invoice, IsoDate, Paise, Receipt } from './types';

/**
 * Business-rule checks run before anything is written (section 4.8, step 2). The database
 * enforces the same rules as a safety net; these functions explain problems in plain language.
 *
 * Limits here are lifetime limits (every allocation and credit note, whatever its date),
 * because R6/R7 caps apply to the documents themselves, not to a position as at a date.
 */

/** What is still open on an invoice, counting every allocation and credit note ever made. */
export function invoiceRemaining(data: ArData, invoiceId: number): Paise {
  const inv = data.invoices.find((i) => i.id === invoiceId);
  if (!inv) return 0;
  let r = inv.total;
  for (const a of data.allocations) if (a.invoiceId === invoiceId) r -= a.amount;
  for (const c of data.creditNotes) if (c.invoiceId === invoiceId) r -= c.total;
  return r;
}

/** What is still unallocated on a receipt, counting every allocation ever made from it. */
export function receiptRemaining(data: ArData, receiptId: number): Paise {
  const r = data.receipts.find((x) => x.id === receiptId);
  if (!r) return 0;
  let left = settlementValue(r);
  for (const a of data.allocations) if (a.receiptId === receiptId) left -= a.amount;
  return left;
}

export interface OpenInvoice {
  invoice: Invoice;
  remaining: Paise;
}

/** R6 ordering for suggestions: oldest first, by due date and then invoice number. */
const oldestFirst = (a: Invoice, b: Invoice) =>
  a.dueDate.localeCompare(b.dueDate) || a.invoiceNo.localeCompare(b.invoiceNo);

/**
 * A customer's invoices that can still take an allocation, oldest first.
 * With `onDate`, only invoices dated on or before it (an allocation cannot predate its invoice).
 */
export function openInvoices(data: ArData, customerId: number, onDate?: IsoDate): OpenInvoice[] {
  return data.invoices
    .filter((i) => i.customerId === customerId && !i.isCancelled && (!onDate || i.invoiceDate <= onDate))
    .sort(oldestFirst)
    .map((invoice) => ({ invoice, remaining: invoiceRemaining(data, invoice.id) }))
    .filter((o) => o.remaining > 0);
}

export interface AllocationLine {
  invoiceId: number;
  amount: Paise;
}

/** R6: the suggested split of an amount across open invoices, oldest first. */
export function suggestAllocation(open: OpenInvoice[], amount: Paise): AllocationLine[] {
  let left = Math.max(0, amount);
  const out: AllocationLine[] = [];
  for (const o of [...open].sort((a, b) => oldestFirst(a.invoice, b.invoice))) {
    if (left <= 0) break;
    const take = Math.min(left, o.remaining);
    if (take > 0) out.push({ invoiceId: o.invoice.id, amount: take });
    left -= take;
  }
  return out;
}

export interface UnappliedReceipt {
  receipt: Receipt;
  remaining: Paise;
}

/** A customer's receipts with credit still to allocate, dated on or before `onDate` if given. */
export function unappliedReceipts(data: ArData, customerId: number, onDate?: IsoDate): UnappliedReceipt[] {
  return data.receipts
    .filter((r) => r.customerId === customerId && (!onDate || r.receiptDate <= onDate))
    .map((receipt) => ({ receipt, remaining: receiptRemaining(data, receipt.id) }))
    .filter((u) => u.remaining > 0)
    .sort((a, b) => a.receipt.receiptDate.localeCompare(b.receipt.receiptDate) || a.receipt.id - b.receipt.id);
}

/**
 * R5: the TDS to pre-fill for a bank amount. TDS is the customer's rate on the taxable value
 * of what is being settled. With settlement = taxable × (1 + GST), and bank = settlement − TDS:
 * TDS = bank × tds% ÷ (100 + GST% − tds%). Only a suggestion: the user saves what was deducted.
 */
export function expectedTds(bank: Paise, tdsRatePct: number, gstRatePct = 18): Paise {
  const t = toBasisPoints(tdsRatePct);
  const g = toBasisPoints(gstRatePct);
  if (bank <= 0 || t <= 0) return 0;
  return roundHalfUp(bank * t, 10_000 + g - t);
}

export interface AllocationRequest {
  customerId: number;
  /** For a new receipt, its date and settlement value; for an existing one, its id. */
  receipt: { id: number } | { receiptDate: IsoDate; settlement: Paise };
  allocationDate: IsoDate;
  lines: AllocationLine[];
}

/** R6: every reason the requested allocations cannot be saved (empty when they can). */
export function checkAllocations(data: ArData, req: AllocationRequest): string[] {
  const errors: string[] = [];
  let receiptDate: IsoDate;
  let available: Paise;
  let label: string;
  if ('id' in req.receipt) {
    const r = data.receipts.find((x) => x.id === (req.receipt as { id: number }).id);
    if (!r) return ['The receipt no longer exists.'];
    if (r.customerId !== req.customerId) return [`Receipt ${r.receiptNo} belongs to a different customer.`];
    receiptDate = r.receiptDate;
    available = receiptRemaining(data, r.id);
    label = `Receipt ${r.receiptNo}`;
  } else {
    receiptDate = req.receipt.receiptDate;
    available = req.receipt.settlement;
    label = 'This receipt';
  }

  if (req.allocationDate < receiptDate) {
    errors.push(`The allocation date (${formatDate(req.allocationDate)}) cannot be before the receipt date (${formatDate(receiptDate)}).`);
  }

  const perInvoice = new Map<number, Paise>();
  let total = 0;
  for (const line of req.lines) {
    if (!Number.isSafeInteger(line.amount) || line.amount <= 0) {
      errors.push('Each allocation must be an amount above zero.');
      continue;
    }
    perInvoice.set(line.invoiceId, (perInvoice.get(line.invoiceId) ?? 0) + line.amount);
    total += line.amount;
  }

  for (const [invoiceId, amount] of perInvoice) {
    const inv = data.invoices.find((i) => i.id === invoiceId);
    if (!inv) { errors.push('One of the invoices no longer exists.'); continue; }
    if (inv.customerId !== req.customerId) { errors.push(`Invoice ${inv.invoiceNo} belongs to a different customer.`); continue; }
    if (inv.isCancelled) { errors.push(`Invoice ${inv.invoiceNo} is cancelled, so nothing can be allocated to it.`); continue; }
    if (req.allocationDate < inv.invoiceDate) {
      errors.push(`Invoice ${inv.invoiceNo} is dated ${formatDate(inv.invoiceDate)}, after the allocation date ${formatDate(req.allocationDate)}.`);
    }
    const remaining = invoiceRemaining(data, invoiceId);
    if (amount > remaining) {
      errors.push(`Invoice ${inv.invoiceNo} has only ${formatMoney(remaining)} left to settle; you allocated ${formatMoney(amount)}.`);
    }
  }

  if (total > available) {
    errors.push(`${label} has only ${formatMoney(available)} to allocate; the allocations add up to ${formatMoney(total)}.`);
  }
  return errors;
}

export interface InvoiceDraft {
  customerId: number;
  invoiceDate: IsoDate;
  taxable: Paise;
  gstRatePct: number;
}

export interface InvoiceTax extends GstSplit {
  total: Paise;
}

export function invoiceTax(state: string, taxable: Paise, ratePct: number): InvoiceTax {
  const g = gstSplit(state, taxable, ratePct);
  return { ...g, total: gstTotal(taxable, g) };
}

/** R3/R4/R9 checks for a new invoice (empty when it can be saved). */
export function checkNewInvoice(data: ArData, d: InvoiceDraft, invoiceNo: string): string[] {
  const errors: string[] = [];
  const c = data.customers.find((x) => x.id === d.customerId);
  if (!c) errors.push('Choose a customer.');
  else if (!c.isActive) errors.push(`${c.name} is inactive, so it cannot be given new invoices. Reactivate it first.`);
  if (!(d.taxable > 0)) errors.push('The taxable value must be above zero.');
  if (invoiceNo.length > MAX_INVOICE_NO_LENGTH) errors.push(`Invoice number ${invoiceNo} is longer than ${MAX_INVOICE_NO_LENGTH} characters.`);
  if (data.invoices.some((i) => i.invoiceNo === invoiceNo)) errors.push(`Invoice number ${invoiceNo} is already used.`);
  return errors;
}

export interface CreditLimitCheck {
  netBalance: Paise;
  projected: Paise;
  limit: Paise;
  over: boolean;
}

/**
 * R9: would a new invoice take the customer's net balance above its credit limit?
 * The balance is taken as at `asOf` (we use the later of today and the invoice date).
 * A warning only: it never blocks the invoice.
 */
export function creditLimitCheck(data: ArData, customerId: number, newTotal: Paise, asOf: IsoDate): CreditLimitCheck | null {
  const pos = customerPosition(data, customerId, asOf);
  if (!pos) return null;
  const projected = pos.netBalance + newTotal;
  return { netBalance: pos.netBalance, projected, limit: pos.customer.creditLimit, over: projected > pos.customer.creditLimit };
}

/** R7 checks for a credit note, and its GST. */
export function checkCreditNote(
  data: ArData, invoiceId: number, date: IsoDate, taxable: Paise,
): { errors: string[]; tax: InvoiceTax | null } {
  const inv = data.invoices.find((i) => i.id === invoiceId);
  if (!inv) return { errors: ['The invoice no longer exists.'], tax: null };
  const cust = data.customers.find((c) => c.id === inv.customerId);
  const errors: string[] = [];
  if (inv.isCancelled) errors.push(`Invoice ${inv.invoiceNo} is cancelled.`);
  if (date < inv.invoiceDate) errors.push(`The credit note date cannot be before the invoice date (${formatDate(inv.invoiceDate)}).`);
  if (!(taxable > 0)) errors.push('The taxable value must be above zero.');
  const tax = creditNoteGst(inv, cust?.state ?? '', Math.max(0, taxable));
  const remaining = invoiceRemaining(data, invoiceId);
  if (taxable > 0 && tax.total > remaining) {
    errors.push(`A credit note of ${formatMoney(tax.total)} (with GST) is more than the ${formatMoney(remaining)} still open on ${inv.invoiceNo}.`);
  }
  return { errors, tax };
}

/** R8: an invoice can be cancelled only if nothing has been allocated or credited against it. */
export function cancellationBlocker(data: ArData, invoiceId: number): string | null {
  const inv = data.invoices.find((i) => i.id === invoiceId);
  if (!inv) return 'The invoice no longer exists.';
  if (inv.isCancelled) return `Invoice ${inv.invoiceNo} is already cancelled.`;
  const allocs = data.allocations.filter((a) => a.invoiceId === invoiceId).length;
  const cns = data.creditNotes.filter((c) => c.invoiceId === invoiceId).length;
  if (allocs || cns) {
    const parts = [allocs ? `${allocs} allocation${allocs > 1 ? 's' : ''}` : '', cns ? `${cns} credit note${cns > 1 ? 's' : ''}` : '']
      .filter(Boolean).join(' and ');
    return `Invoice ${inv.invoiceNo} has ${parts} against it. Remove the allocations (credit notes cannot be removed) before cancelling.`;
  }
  return null;
}

/** R6: a receipt can be deleted only when nothing has been allocated from it. */
export function receiptDeleteBlocker(data: ArData, receiptId: number): string | null {
  const r = data.receipts.find((x) => x.id === receiptId);
  if (!r) return 'The receipt no longer exists.';
  const n = data.allocations.filter((a) => a.receiptId === receiptId).length;
  return n ? `Receipt ${r.receiptNo} still has ${n} allocation${n > 1 ? 's' : ''}. Remove them first.` : null;
}
