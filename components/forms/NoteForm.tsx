'use client';

import { NOTE_TYPES } from '@/lib/ar/types';
import { FieldError, FormErrors, inputClass, labelClass, type FormAction } from '../FormBits';
import { buttonClass } from '../ui';
import { useForm } from './useForm';

/** R16: add a note with an optional follow-up and an optional promise to pay. */
export function NoteForm({ action, customerId, invoices, fixedInvoiceId, today }: {
  action: FormAction;
  customerId: number;
  invoices: { id: number; invoiceNo: string }[];
  fixedInvoiceId?: number;
  today: string;
}) {
  const { state, pending, onSubmit, formRef } = useForm(action, { resetOnSuccess: true });
  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-3" noValidate>
      <FormErrors state={state} />
      <input type="hidden" name="customer_id" value={customerId} />
      {fixedInvoiceId !== undefined && <input type="hidden" name="invoice_id" value={fixedInvoiceId} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="note_date" className={labelClass}>Date *</label>
          <input id="note_date" name="note_date" type="date" defaultValue={today} className={inputClass} />
          <FieldError state={state} name="note_date" />
        </div>
        <div>
          <label htmlFor="note_type" className={labelClass}>Type *</label>
          <select id="note_type" name="note_type" defaultValue="Call" className={inputClass}>
            {NOTE_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        {fixedInvoiceId === undefined && (
          <div>
            <label htmlFor="invoice_id" className={labelClass}>Invoice (optional)</label>
            <select id="invoice_id" name="invoice_id" defaultValue="" className={inputClass}>
              <option value="">None</option>
              {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNo}</option>)}
            </select>
          </div>
        )}
      </div>
      <div>
        <label htmlFor="body" className={labelClass}>Note *</label>
        <textarea id="body" name="body" rows={2} maxLength={2000} className={inputClass} />
        <FieldError state={state} name="body" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="follow_up_date" className={labelClass}>Follow up on</label>
          <input id="follow_up_date" name="follow_up_date" type="date" className={inputClass} />
          <FieldError state={state} name="follow_up_date" />
        </div>
        <div>
          <label htmlFor="promise_date" className={labelClass}>Promised to pay by</label>
          <input id="promise_date" name="promise_date" type="date" className={inputClass} />
          <FieldError state={state} name="promise_date" />
        </div>
        <div>
          <label htmlFor="promise_amount" className={labelClass}>Promised amount (₹)</label>
          <input id="promise_amount" name="promise_amount" inputMode="decimal" className={inputClass} />
          <FieldError state={state} name="promise_amount" />
        </div>
      </div>
      <p className="text-xs text-slate-500">A promise to pay needs both a date and an amount, or neither.</p>
      <button type="submit" disabled={pending} className={buttonClass('primary')}>{pending ? 'Saving…' : 'Add note'}</button>
    </form>
  );
}
