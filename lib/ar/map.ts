import type { ArData, NoteType, Paise, ReceiptMode } from './types';

/**
 * Converts raw database rows (snake_case, rupees) to ArData (camelCase, paise).
 * Pure, so the loader and the tests (which read a JSON fixture) share it.
 */

type Row = Record<string, unknown>;
export interface RawTables {
  customers: Row[];
  invoices: Row[];
  credit_notes: Row[];
  receipts: Row[];
  allocations: Row[];
  notes: Row[];
}

/** Rupees (number or numeric string) to whole paise, converted once on arrival. */
export const paise = (rupees: unknown): Paise => Math.round(Number(rupees) * 100);
const paiseOrNull = (v: unknown): Paise | null => (v === null || v === undefined ? null : paise(v));
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const strOrNull = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));
const byId = <T extends { id: number }>(a: T, b: T) => a.id - b.id;

export function mapTables(t: RawTables): ArData {
  return {
    customers: t.customers
      .map((r) => ({
        id: Number(r.id),
        code: str(r.code),
        name: str(r.name),
        city: str(r.city),
        state: str(r.state),
        contactPerson: str(r.contact_person),
        email: str(r.email),
        phone: strOrNull(r.phone),
        gstin: strOrNull(r.gstin),
        creditDays: Number(r.credit_days),
        creditLimit: paise(r.credit_limit),
        tdsRatePct: Number(r.tds_rate_pct),
        isActive: Boolean(r.is_active),
      }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    invoices: t.invoices
      .map((r) => ({
        id: Number(r.id),
        invoiceNo: str(r.invoice_no),
        customerId: Number(r.customer_id),
        invoiceDate: str(r.invoice_date),
        dueDate: str(r.due_date),
        description: str(r.description),
        taxableValue: paise(r.taxable_value),
        gstRatePct: Number(r.gst_rate_pct),
        cgst: paise(r.cgst),
        sgst: paise(r.sgst),
        igst: paise(r.igst),
        total: paise(r.total),
        isCancelled: Boolean(r.is_cancelled),
        isDisputed: Boolean(r.is_disputed),
      }))
      .sort(byId),
    creditNotes: t.credit_notes
      .map((r) => ({
        id: Number(r.id),
        creditNoteNo: str(r.credit_note_no),
        invoiceId: Number(r.invoice_id),
        creditNoteDate: str(r.credit_note_date),
        taxableValue: paise(r.taxable_value),
        cgst: paise(r.cgst),
        sgst: paise(r.sgst),
        igst: paise(r.igst),
        total: paise(r.total),
        reason: str(r.reason),
      }))
      .sort(byId),
    receipts: t.receipts
      .map((r) => ({
        id: Number(r.id),
        receiptNo: str(r.receipt_no),
        customerId: Number(r.customer_id),
        receiptDate: str(r.receipt_date),
        bankAmount: paise(r.bank_amount),
        tdsAmount: paise(r.tds_amount),
        mode: str(r.mode) as ReceiptMode,
        reference: str(r.reference),
      }))
      .sort(byId),
    allocations: t.allocations
      .map((r) => ({
        id: Number(r.id),
        receiptId: Number(r.receipt_id),
        invoiceId: Number(r.invoice_id),
        allocationDate: str(r.allocation_date),
        amount: paise(r.amount),
      }))
      .sort(byId),
    notes: t.notes
      .map((r) => ({
        id: Number(r.id),
        customerId: Number(r.customer_id),
        invoiceId: r.invoice_id === null || r.invoice_id === undefined ? null : Number(r.invoice_id),
        noteDate: str(r.note_date),
        noteType: str(r.note_type) as NoteType,
        body: str(r.body),
        followUpDate: strOrNull(r.follow_up_date),
        followUpDone: Boolean(r.follow_up_done),
        promiseDate: strOrNull(r.promise_date),
        promiseAmount: paiseOrNull(r.promise_amount),
      }))
      .sort(byId),
  };
}
