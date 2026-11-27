'use client';

import type { Customer } from '@/lib/ar/types';
import { rupeesPlain } from '@/lib/format';
import { INDIAN_STATES } from '@/lib/states';
import { FieldError, FormErrors, inputClass, labelClass, type FormAction } from '../FormBits';
import { buttonClass } from '../ui';
import { useForm } from './useForm';

/** Add or edit a customer. All validation is repeated on the server (zod). */
export function CustomerForm({ action, customer, asof, cancelHref }: {
  action: FormAction; customer?: Customer; asof: string | null; cancelHref: string;
}) {
  const { state, pending, onSubmit } = useForm(action);
  const init = {
    code: customer?.code ?? '',
    name: customer?.name ?? '',
    city: customer?.city ?? '',
    state: customer?.state ?? '',
    contact_person: customer?.contactPerson ?? '',
    email: customer?.email ?? '',
    phone: customer?.phone ?? '',
    gstin: customer?.gstin ?? '',
    credit_days: customer ? String(customer.creditDays) : '30',
    credit_limit: customer ? rupeesPlain(customer.creditLimit) : '',
    tds_rate_pct: customer ? String(customer.tdsRatePct) : '10',
  };
  const field = (name: keyof typeof init, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={name} className={labelClass}>{label}</label>
      <input id={name} name={name} defaultValue={init[name]} className={inputClass} {...props} />
      <FieldError state={state} name={name} />
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {asof && <input type="hidden" name="asof" value={asof} />}
      <FormErrors state={state} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {field('code', 'Customer code *', { required: true, maxLength: 20, placeholder: 'C009' })}
        {field('name', 'Name *', { required: true })}
        {field('contact_person', 'Contact person *', { required: true })}
        {field('email', 'Email *', { type: 'email', required: true })}
        {field('phone', 'Phone')}
        {field('city', 'City *', { required: true })}
        <div>
          <label htmlFor="state" className={labelClass}>State *</label>
          <select id="state" name="state" defaultValue={init.state} className={inputClass} required>
            <option value="">Choose…</option>
            {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <p className="mt-1 text-xs text-slate-500">Maharashtra → CGST + SGST; any other state → IGST.</p>
          <FieldError state={state} name="state" />
        </div>
        {field('gstin', 'GSTIN (15 characters, optional)', { maxLength: 15, className: `${inputClass} uppercase` })}
        {field('credit_days', 'Credit days *', { inputMode: 'numeric', required: true })}
        {field('credit_limit', 'Credit limit (₹) *', { inputMode: 'decimal', required: true })}
        {field('tds_rate_pct', 'TDS rate (%) *', { inputMode: 'decimal', required: true })}
      </div>
      {customer && (
        <p className="text-xs text-slate-500">
          Changing credit days affects new invoices only; existing invoices keep their due dates (R2).
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass('primary')}>{pending ? 'Saving…' : 'Save customer'}</button>
        <a href={cancelHref} className={buttonClass('secondary')}>Cancel</a>
      </div>
    </form>
  );
}
