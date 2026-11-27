'use client';

import { useState } from 'react';
import { isValidIsoDate } from '@/lib/ar/dates';
import { creditNoteGst } from '@/lib/ar/gst';
import { nextNumber, type NumberSource } from '@/lib/ar/numbering';
import type { Invoice, Paise } from '@/lib/ar/types';
import { formatDate, formatMoney, parseRupees } from '@/lib/format';
import { FieldError, FormErrors, inputClass, labelClass, type FormAction } from '../FormBits';
import { buttonClass } from '../ui';
import { useForm } from './useForm';

/** R7: raise a credit note against an invoice. GST uses the invoice's rate and split. */
export function CreditNoteForm({ action, invoice, customerState, remaining, numbers, today }: {
  action: FormAction; invoice: Invoice; customerState: string; remaining: Paise; numbers: NumberSource; today: string;
}) {
  const [date, setDate] = useState(today > invoice.invoiceDate ? today : invoice.invoiceDate);
  const [taxable, setTaxable] = useState('');
  const [reason, setReason] = useState('');
  const { state, pending, onSubmit } = useForm(action, { onSuccess: () => { setTaxable(''); setReason(''); } });

  const taxablePaise = parseRupees(taxable);
  const tax = taxablePaise !== null ? creditNoteGst(invoice, customerState, taxablePaise) : null;
  const over = tax !== null && tax.total > remaining;
  const early = isValidIsoDate(date) && date < invoice.invoiceDate;

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <FormErrors state={state} />
      <p className="text-sm text-slate-600">
        Open on this invoice (all dates): <strong>{formatMoney(remaining)}</strong>. A credit note cannot exceed it.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="cn_date" className={labelClass}>Credit note date *</label>
          <input id="cn_date" name="credit_note_date" type="date" min={invoice.invoiceDate} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          {early && <p className="mt-1 text-xs text-red-700">Cannot be before the invoice date ({formatDate(invoice.invoiceDate)}).</p>}
          <FieldError state={state} name="credit_note_date" />
        </div>
        <div>
          <label htmlFor="cn_taxable" className={labelClass}>Taxable value (₹) *</label>
          <input id="cn_taxable" name="taxable_value" inputMode="decimal" value={taxable} onChange={(e) => setTaxable(e.target.value)} className={inputClass} />
          <FieldError state={state} name="taxable_value" />
        </div>
        <div>
          <label htmlFor="cn_reason" className={labelClass}>Reason *</label>
          <input id="cn_reason" name="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={inputClass} />
          <FieldError state={state} name="reason" />
        </div>
      </div>
      <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        <span className="text-slate-500">Preview:</span>{' '}
        {isValidIsoDate(date) ? nextNumber('creditNote', numbers, date) : '—'} ·{' '}
        {tax ? (
          <>
            taxable {formatMoney(taxablePaise!)}
            {tax.igst > 0 ? ` + IGST ${formatMoney(tax.igst)}` : ` + CGST ${formatMoney(tax.cgst)} + SGST ${formatMoney(tax.sgst)}`}
            {' = '}<strong>{formatMoney(tax.total)}</strong>
          </>
        ) : 'enter a taxable value'}
        {over && <p className="mt-1 text-red-700">That is more than the {formatMoney(remaining)} still open.</p>}
      </div>
      <button type="submit" disabled={pending || over} className={buttonClass('primary')}>{pending ? 'Saving…' : 'Raise credit note'}</button>
    </form>
  );
}
