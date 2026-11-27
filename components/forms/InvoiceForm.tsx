'use client';

import { useState } from 'react';
import { dueDate, maxDate, isValidIsoDate } from '@/lib/ar/dates';
import { GST_RATES, isIntraState } from '@/lib/ar/gst';
import { MAX_INVOICE_NO_LENGTH, nextNumber } from '@/lib/ar/numbering';
import { creditLimitCheck, invoiceTax } from '@/lib/ar/rules';
import type { ArData } from '@/lib/ar/types';
import { formatDate, formatMoney, parseRupees } from '@/lib/format';
import { FieldError, FormErrors, inputClass, labelClass, type FormAction } from '../FormBits';
import { buttonClass } from '../ui';
import { useForm } from './useForm';

/**
 * Create an invoice. Before saving it previews the tax split, total, due date and next number,
 * and warns (without blocking) when the invoice would take the customer over its credit limit (R9).
 */
export function InvoiceForm({ action, data, today, asof, defaultCustomerId }: {
  action: FormAction; data: ArData; today: string; asof: string | null; defaultCustomerId: number | null;
}) {
  const { state, pending, onSubmit } = useForm(action);
  const active = data.customers.filter((c) => c.isActive);
  const [customerId, setCustomerId] = useState<number | null>(
    defaultCustomerId && active.some((c) => c.id === defaultCustomerId) ? defaultCustomerId : null,
  );
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState('');
  const [taxable, setTaxable] = useState('');
  const [rate, setRate] = useState('18');

  const customer = active.find((c) => c.id === customerId) ?? null;
  const taxablePaise = parseRupees(taxable);
  const dateOk = isValidIsoDate(date);
  const tax = customer && taxablePaise !== null ? invoiceTax(customer.state, taxablePaise, Number(rate)) : null;
  const number = dateOk ? nextNumber('invoice', data, date) : null;
  const limit = customer && tax && dateOk ? creditLimitCheck(data, customer.id, tax.total, maxDate(today, date)) : null;
  const inactive = data.customers.filter((c) => !c.isActive);

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_22rem]" noValidate>
      {asof && <input type="hidden" name="asof" value={asof} />}
      <div className="space-y-4">
        <FormErrors state={state} />
        <div>
          <label htmlFor="customer_id" className={labelClass}>Customer *</label>
          <select id="customer_id" name="customer_id" value={customerId ?? ''} onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
            <option value="">Choose an active customer…</option>
            {active.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </select>
          {inactive.length > 0 && (
            <p className="mt-1 text-xs text-slate-500">Inactive customers cannot be invoiced: {inactive.map((c) => c.code).join(', ')}.</p>
          )}
          <FieldError state={state} name="customer_id" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="invoice_date" className={labelClass}>Invoice date *</label>
            <input id="invoice_date" name="invoice_date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            <FieldError state={state} name="invoice_date" />
          </div>
          <div>
            <label htmlFor="gst_rate_pct" className={labelClass}>GST rate *</label>
            <select id="gst_rate_pct" name="gst_rate_pct" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClass}>
              {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="description" className={labelClass}>Description *</label>
          <input id="description" name="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} className={inputClass} />
          <FieldError state={state} name="description" />
        </div>
        <div>
          <label htmlFor="taxable_value" className={labelClass}>Taxable value (₹) *</label>
          <input id="taxable_value" name="taxable_value" inputMode="decimal" value={taxable} onChange={(e) => setTaxable(e.target.value)} className={inputClass} placeholder="75000.00" />
          {taxable !== '' && taxablePaise === null && <p className="mt-1 text-xs text-red-700">Enter an amount in rupees, with at most 2 decimals.</p>}
          <FieldError state={state} name="taxable_value" />
        </div>
        <button type="submit" disabled={pending} className={buttonClass('primary')}>{pending ? 'Saving…' : 'Create invoice'}</button>
      </div>

      <aside className="h-fit space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
        <h2 className="font-semibold">Preview</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-slate-500">Number</dt>
          <dd className="num">{number ?? '—'}{number && number.length > MAX_INVOICE_NO_LENGTH && ' (too long!)'}</dd>
          <dt className="text-slate-500">Due date</dt>
          <dd className="num">{customer && dateOk ? `${formatDate(dueDate(date, customer.creditDays))} (${customer.creditDays} days)` : '—'}</dd>
          <dt className="text-slate-500">Taxable value</dt>
          <dd className="num">{taxablePaise !== null ? formatMoney(taxablePaise) : '—'}</dd>
          {customer && isIntraState(customer.state) ? (
            <>
              <dt className="text-slate-500">CGST {Number(rate) / 2}%</dt>
              <dd className="num">{tax ? formatMoney(tax.cgst) : '—'}</dd>
              <dt className="text-slate-500">SGST {Number(rate) / 2}%</dt>
              <dd className="num">{tax ? formatMoney(tax.sgst) : '—'}</dd>
            </>
          ) : (
            <>
              <dt className="text-slate-500">IGST {rate}%</dt>
              <dd className="num">{tax ? formatMoney(tax.igst) : '—'}</dd>
            </>
          )}
          <dt className="font-semibold">Total</dt>
          <dd className="num font-semibold">{tax ? formatMoney(tax.total) : '—'}</dd>
        </dl>
        {customer && <p className="text-xs text-slate-500">{customer.state}: {isIntraState(customer.state) ? 'intra-state supply (CGST + SGST)' : 'inter-state supply (IGST)'}.</p>}
        {limit && (
          <div className={`rounded border px-2 py-1.5 text-xs ${limit.over ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-slate-200 bg-white text-slate-600'}`}>
            {limit.over && <strong className="block">Over credit limit: you can still save.</strong>}
            Net balance {formatMoney(limit.netBalance)} + this invoice = {formatMoney(limit.projected)}, against a limit of {formatMoney(limit.limit)}.
          </div>
        )}
      </aside>
    </form>
  );
}
