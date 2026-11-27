import { minDate } from './dates';
import { settlementValue } from './positions';
import type { ArData, IsoDate, Note, Paise } from './types';

export type PromiseStatus = 'Kept' | 'Broken' | 'Pending';

export interface PromisePosition {
  note: Note;
  promiseDate: IsoDate;
  promiseAmount: Paise;
  /** Settlement value of the customer's receipts dated from note_date to min(promise_date, asOf). */
  received: Paise;
  status: PromiseStatus;
}

/** R16: every promise to pay noted on or before asOf, with its status. */
export function promiseStatuses(data: ArData, asOf: IsoDate): PromisePosition[] {
  const out: PromisePosition[] = [];
  for (const note of data.notes) {
    if (note.noteDate > asOf || note.promiseDate === null || note.promiseAmount === null) continue;
    const until = minDate(note.promiseDate, asOf);
    let received = 0;
    for (const r of data.receipts) {
      if (r.customerId === note.customerId && r.receiptDate >= note.noteDate && r.receiptDate <= until) {
        received += settlementValue(r);
      }
    }
    const status: PromiseStatus =
      received >= note.promiseAmount ? 'Kept' : note.promiseDate < asOf ? 'Broken' : 'Pending';
    out.push({ note, promiseDate: note.promiseDate, promiseAmount: note.promiseAmount, received, status });
  }
  return out;
}

/** R16: open follow-ups (not marked done) with a follow-up date on or before asOf. */
export function followUpsDue(data: ArData, asOf: IsoDate): Note[] {
  return data.notes
    .filter((n) => n.noteDate <= asOf && n.followUpDate !== null && n.followUpDate <= asOf && !n.followUpDone)
    .sort((a, b) => (a.followUpDate! < b.followUpDate! ? -1 : a.followUpDate! > b.followUpDate! ? 1 : a.id - b.id));
}

/** R10: the notes that exist as at asOf, newest first. */
export function notesAsOf(data: ArData, asOf: IsoDate): Note[] {
  return data.notes
    .filter((n) => n.noteDate <= asOf)
    .sort((a, b) => (a.noteDate < b.noteDate ? 1 : a.noteDate > b.noteDate ? -1 : b.id - a.id));
}
