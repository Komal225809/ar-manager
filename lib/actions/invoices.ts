'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { dueDate } from '@/lib/ar/dates';
import { GST_RATES } from '@/lib/ar/gst';
import { loadArData } from '@/lib/ar/load';
import { nextNumber } from '@/lib/ar/numbering';
import { cancellationBlocker, checkCreditNote, checkNewInvoice, invoiceTax } from '@/lib/ar/rules';
import { db } from '@/lib/db';
import { friendlyDbError, isDuplicateKey } from '@/lib/db-errors';
import { toRupees } from '@/lib/format';
import { href } from '@/lib/url';
import { formObject, issues, zAmount, zDate, zId } from '@/lib/validation';
import { fail, type ActionState } from './state';
import { keptAsOf, refreshAll } from './common';

const InvoiceSchema = z.object({
  customer_id: zId('customer'),
  invoice_date: zDate('The invoice date'),
  description: z.string().trim().min(1, { error: 'Enter a description.' }).max(300, { error: 'The description is too long.' }),
  taxable_value: zAmount('The taxable value'),
  gst_rate_pct: z.enum(GST_RATES.map(String) as [string, ...string[]], { error: 'Choose a GST rate.' }).transform(Number),
});

/** Create an invoice: number, due date and GST are worked out here (R2, R3, R4) and sent. */
export async function createInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = InvoiceSchema.safeParse(values);
  if (!parsed.success) return { ok: false, ...issues(parsed.error), values };
  const v = parsed.data;

  let newId: number | null = null;
  for (let attempt = 0; attempt < 2 && newId === null; attempt++) {
    const data = await loadArData();
    const customer = data.customers.find((c) => c.id === v.customer_id);
    const invoiceNo = nextNumber('invoice', data, v.invoice_date);
    const errors = checkNewInvoice(data, { customerId: v.customer_id, invoiceDate: v.invoice_date, taxable: v.taxable_value, gstRatePct: v.gst_rate_pct }, invoiceNo);
    if (errors.length || !customer) return fail(errors, { values });

    const tax = invoiceTax(customer.state, v.taxable_value, v.gst_rate_pct);
    const { data: ins, error } = await db.from('invoices').insert({
      invoice_no: invoiceNo,
      customer_id: customer.id,
      invoice_date: v.invoice_date,
      due_date: dueDate(v.invoice_date, customer.creditDays),
      description: v.description,
      taxable_value: toRupees(v.taxable_value),
      gst_rate_pct: v.gst_rate_pct,
      cgst: toRupees(tax.cgst),
      sgst: toRupees(tax.sgst),
      igst: toRupees(tax.igst),
      total: toRupees(tax.total),
      is_cancelled: false,
      is_disputed: false,
    }).select('id').single();
    if (error && isDuplicateKey(error) && attempt === 0) continue; // another tab took the number: work it out again
    if (error) return fail(friendlyDbError(error), { values });
    newId = ins.id as number;
  }
  if (newId === null) return fail('Could not get a free invoice number. Please try again.', { values });
  refreshAll();
  redirect(href(`/invoices/${newId}`, keptAsOf(fd)));
}

/** Set or clear the disputed flag (one of the two fields an invoice allows to change). */
export async function setDisputed(invoiceId: number, disputed: boolean, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const { error } = await db.from('invoices').update({ is_disputed: disputed }).eq('id', invoiceId);
  if (error) return fail(friendlyDbError(error));
  refreshAll();
  return { ok: true, message: disputed ? 'Marked as disputed.' : 'Dispute cleared.' };
}

/** R8: cancel an invoice that has nothing allocated or credited against it. */
export async function cancelInvoice(invoiceId: number, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const data = await loadArData();
  const blocker = cancellationBlocker(data, invoiceId);
  if (blocker) return fail(blocker);
  const { error } = await db.from('invoices').update({ is_cancelled: true }).eq('id', invoiceId);
  if (error) return fail(friendlyDbError(error));
  refreshAll();
  return { ok: true, message: 'Invoice cancelled. Its number stays used.' };
}

const CreditNoteSchema = z.object({
  credit_note_date: zDate('The credit note date'),
  taxable_value: zAmount('The taxable value'),
  reason: z.string().trim().min(1, { error: 'Enter the reason for the credit note.' }).max(300, { error: 'The reason is too long.' }),
});

/** R7: raise a credit note against an invoice, with GST at the invoice's rate and split. */
export async function createCreditNote(invoiceId: number, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = CreditNoteSchema.safeParse(values);
  if (!parsed.success) return { ok: false, ...issues(parsed.error), values };
  const v = parsed.data;

  for (let attempt = 0; attempt < 2; attempt++) {
    const data = await loadArData();
    const { errors, tax } = checkCreditNote(data, invoiceId, v.credit_note_date, v.taxable_value);
    if (errors.length || !tax) return fail(errors, { values });
    const creditNoteNo = nextNumber('creditNote', data, v.credit_note_date);
    const { error } = await db.from('credit_notes').insert({
      credit_note_no: creditNoteNo,
      invoice_id: invoiceId,
      credit_note_date: v.credit_note_date,
      taxable_value: toRupees(v.taxable_value),
      cgst: toRupees(tax.cgst),
      sgst: toRupees(tax.sgst),
      igst: toRupees(tax.igst),
      total: toRupees(tax.total),
      reason: v.reason,
    });
    if (error && isDuplicateKey(error) && attempt === 0) continue;
    if (error) return fail(friendlyDbError(error), { values });
    refreshAll();
    return { ok: true, message: `Credit note ${creditNoteNo} raised.` };
  }
  return fail('Could not get a free credit note number. Please try again.', { values });
}
