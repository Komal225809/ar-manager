'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { loadArData } from '@/lib/ar/load';
import { nextNumber } from '@/lib/ar/numbering';
import { checkAllocations, receiptDeleteBlocker, type AllocationLine } from '@/lib/ar/rules';
import { RECEIPT_MODES } from '@/lib/ar/types';
import { db } from '@/lib/db';
import { friendlyDbError, isDuplicateKey } from '@/lib/db-errors';
import { parseRupees, toRupees } from '@/lib/format';
import { href } from '@/lib/url';
import { formObject, issues, zAmount, zDate, zId } from '@/lib/validation';
import { fail, type ActionState } from './state';
import { allocationFields, keptAsOf, refreshAll } from './common';

/** Reads alloc_<invoiceId> fields into paise, reporting any that are not valid amounts. */
function readLines(fd: FormData): { lines: AllocationLine[]; errors: string[] } {
  const lines: AllocationLine[] = [];
  const errors: string[] = [];
  for (const f of allocationFields(fd)) {
    const p = parseRupees(f.raw);
    if (p === null) errors.push(`"${f.raw}" is not a valid allocation amount.`);
    else if (p > 0) lines.push({ invoiceId: f.invoiceId, amount: p });
  }
  return { lines, errors };
}

const ReceiptSchema = z.object({
  customer_id: zId('customer'),
  receipt_date: zDate('The receipt date'),
  bank_amount: zAmount('The bank amount'),
  tds_amount: zAmount('The TDS amount'),
  mode: z.enum(RECEIPT_MODES, { error: 'Choose how the payment was made.' }),
  reference: z.string().trim().min(1, { error: 'Enter the UTR, UPI or cheque reference.' }).max(100, { error: 'The reference is too long.' }),
});

/**
 * Record a payment and its allocations together. The API has no transactions, so if the
 * allocations cannot be saved, the receipt just created is deleted again (section 4.8).
 */
export async function createReceipt(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = ReceiptSchema.safeParse(values);
  if (!parsed.success) return { ok: false, ...issues(parsed.error), values };
  const v = parsed.data;
  const { lines, errors: lineErrors } = readLines(fd);
  if (lineErrors.length) return fail(lineErrors, { values });

  const settlement = v.bank_amount + v.tds_amount;
  if (settlement <= 0) return fail('Enter the amount received (bank amount plus TDS must be above zero).', { values });

  let receiptId: number | null = null;
  let receiptNo = '';
  for (let attempt = 0; attempt < 2 && receiptId === null; attempt++) {
    const data = await loadArData();
    const customer = data.customers.find((c) => c.id === v.customer_id);
    if (!customer) return fail('Choose a customer.', { values });
    const errors = checkAllocations(data, {
      customerId: customer.id,
      receipt: { receiptDate: v.receipt_date, settlement },
      allocationDate: v.receipt_date,
      lines,
    });
    if (errors.length) return fail(errors, { values });

    receiptNo = nextNumber('receipt', data, v.receipt_date);
    const { data: ins, error } = await db.from('receipts').insert({
      receipt_no: receiptNo,
      customer_id: customer.id,
      receipt_date: v.receipt_date,
      bank_amount: toRupees(v.bank_amount),
      tds_amount: toRupees(v.tds_amount),
      mode: v.mode,
      reference: v.reference,
    }).select('id').single();
    if (error && isDuplicateKey(error) && attempt === 0) continue;
    if (error) return fail(friendlyDbError(error), { values });
    receiptId = ins.id as number;
  }
  if (receiptId === null) return fail('Could not get a free receipt number. Please try again.', { values });

  if (lines.length) {
    const { error } = await db.from('allocations').insert(lines.map((l) => ({
      receipt_id: receiptId,
      invoice_id: l.invoiceId,
      allocation_date: v.receipt_date,
      amount: toRupees(l.amount),
    })));
    if (error) {
      const { error: undoError } = await db.from('receipts').delete().eq('id', receiptId);
      const why = friendlyDbError(error);
      return fail(
        undoError
          ? [`The allocations could not be saved: ${why}`, `Receipt ${receiptNo} was saved without allocations and could not be removed (${friendlyDbError(undoError)}). Delete it from the customer page.`]
          : [`Nothing was saved. The allocations were rejected: ${why}`],
        { values },
      );
    }
  }
  refreshAll();
  redirect(href(`/customers/${v.customer_id}`, keptAsOf(fd), { saved: receiptNo }));
}

const AllocateSchema = z.object({
  customer_id: zId('customer'),
  receipt_id: zId('receipt with unapplied credit'),
  allocation_date: zDate('The allocation date'),
});

/** R6: allocate a receipt's unapplied credit to open invoices, with its own allocation date. */
export async function allocateCredit(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = AllocateSchema.safeParse(values);
  if (!parsed.success) return { ok: false, ...issues(parsed.error), values };
  const v = parsed.data;
  const { lines, errors: lineErrors } = readLines(fd);
  if (lineErrors.length) return fail(lineErrors, { values });
  if (!lines.length) return fail('Enter an amount against at least one invoice.', { values });

  const data = await loadArData();
  const errors = checkAllocations(data, {
    customerId: v.customer_id, receipt: { id: v.receipt_id }, allocationDate: v.allocation_date, lines,
  });
  if (errors.length) return fail(errors, { values });

  const { error } = await db.from('allocations').insert(lines.map((l) => ({
    receipt_id: v.receipt_id,
    invoice_id: l.invoiceId,
    allocation_date: v.allocation_date,
    amount: toRupees(l.amount),
  })));
  if (error) return fail(friendlyDbError(error), { values });
  refreshAll();
  return { ok: true, message: `Allocated ${lines.length} line${lines.length > 1 ? 's' : ''}.` };
}

/** Correction: remove an allocation. The credit goes back to the receipt as unapplied. */
export async function removeAllocation(allocationId: number, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const { error } = await db.from('allocations').delete().eq('id', allocationId);
  if (error) return fail(friendlyDbError(error));
  refreshAll();
  return { ok: true, message: 'Allocation removed.' };
}

/** Correction: delete a receipt that has no allocations. */
export async function deleteReceipt(receiptId: number, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const data = await loadArData();
  const blocker = receiptDeleteBlocker(data, receiptId);
  if (blocker) return fail(blocker);
  const { error } = await db.from('receipts').delete().eq('id', receiptId);
  if (error) return fail(friendlyDbError(error));
  refreshAll();
  return { ok: true, message: 'Receipt deleted.' };
}
