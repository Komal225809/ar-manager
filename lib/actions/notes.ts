'use server';

import { z } from 'zod';
import { loadArData } from '@/lib/ar/load';
import { NOTE_TYPES } from '@/lib/ar/types';
import { db } from '@/lib/db';
import { friendlyDbError } from '@/lib/db-errors';
import { formatDate, toRupees } from '@/lib/format';
import { formObject, issues, zDate, zId, zOptionalAmount, zOptionalDate } from '@/lib/validation';
import { fail, type ActionState } from './state';
import { refreshAll } from './common';

const NoteSchema = z
  .object({
    customer_id: zId('customer'),
    invoice_id: z.string().trim().optional().transform((s) => (s ? Number(s) : null)),
    note_date: zDate('The note date'),
    note_type: z.enum(NOTE_TYPES, { error: 'Choose the type of note.' }),
    body: z.string().trim().min(1, { error: 'Write the note.' }).max(2000, { error: 'The note is too long.' }),
    follow_up_date: zOptionalDate('The follow-up date'),
    promise_date: zOptionalDate('The promise date'),
    promise_amount: zOptionalAmount('The promised amount'),
  })
  .superRefine((v, ctx) => {
    if ((v.promise_date === null) !== (v.promise_amount === null)) {
      ctx.addIssue({ code: 'custom', path: [v.promise_date === null ? 'promise_date' : 'promise_amount'], message: 'A promise to pay needs both a date and an amount (or neither).' });
    }
    if (v.promise_amount !== null && v.promise_amount <= 0) {
      ctx.addIssue({ code: 'custom', path: ['promise_amount'], message: 'The promised amount must be above zero.' });
    }
    if (v.follow_up_date && v.follow_up_date < v.note_date) {
      ctx.addIssue({ code: 'custom', path: ['follow_up_date'], message: `The follow-up date cannot be before the note date (${formatDate(v.note_date)}).` });
    }
    if (v.promise_date && v.promise_date < v.note_date) {
      ctx.addIssue({ code: 'custom', path: ['promise_date'], message: `The promise date cannot be before the note date (${formatDate(v.note_date)}).` });
    }
  });

/** R16: add a note, with an optional follow-up and an optional promise to pay. */
export async function addNote(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = NoteSchema.safeParse(values);
  if (!parsed.success) return { ok: false, ...issues(parsed.error), values };
  const v = parsed.data;

  if (v.invoice_id !== null) {
    const data = await loadArData();
    const inv = data.invoices.find((i) => i.id === v.invoice_id);
    if (!inv || inv.customerId !== v.customer_id) return fail('That invoice belongs to a different customer.', { values });
  }

  const { error } = await db.from('notes').insert({
    customer_id: v.customer_id,
    invoice_id: v.invoice_id,
    note_date: v.note_date,
    note_type: v.note_type,
    body: v.body,
    follow_up_date: v.follow_up_date,
    follow_up_done: false,
    promise_date: v.promise_date,
    promise_amount: v.promise_amount === null ? null : toRupees(v.promise_amount),
  });
  if (error) return fail(friendlyDbError(error), { values });
  refreshAll();
  return { ok: true, message: 'Note added.' };
}

/** Mark a follow-up as done (or reopen it). */
export async function setFollowUpDone(noteId: number, done: boolean, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const { error } = await db.from('notes').update({ follow_up_done: done }).eq('id', noteId);
  if (error) return fail(friendlyDbError(error));
  refreshAll();
  return { ok: true, message: done ? 'Follow-up marked as done.' : 'Follow-up reopened.' };
}
