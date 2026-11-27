'use client';

import { useState } from 'react';
import { isValidIsoDate } from '@/lib/ar/dates';
import { nextNumber } from '@/lib/ar/numbering';
import { expectedTds, openInvoices, unappliedReceipts } from '@/lib/ar/rules';
import { RECEIPT_MODES, type ArData } from '@/lib/ar/types';
import { formatMoney, parseRupees, rupeesPlain } from '@/lib/format';
import { FieldError, FormErrors, inputClass, labelClass, type FormAction } from '../FormBits';
import { buttonClass } from '../ui';
import { AllocationTable, useAllocations } from './AllocationTable';
import { useForm } from './useForm';

/**
 * Record a payment (R5, R6). TDS is pre-filled from the customer's rate; the open invoices
 * get an oldest-first suggestion the user can edit; the rest stays as unapplied credit.
 */
export function ReceiptForm({ action, data, today, asof, defaultCustomerId }: {
  action: FormAction; data: ArData; today: string; asof: string | null; defaultCustomerId: number | null;
}) {
  const { state, pending, onSubmit } = useForm(action);
  const [customerId, setCustomerId] = useState<number | null>(
    defaultCustomerId && data.customers.some((c) => c.id === defaultCustomerId) ? defaultCustomerId : null,
  );
  const [date, setDate] = useState(today);
  const [bank, setBank] = useState('');
  const [tdsManual, setTdsManual] = useState<string | null>(null);
  const [mode, setMode] = useState<string>('NEFT');
  const [reference, setReference] = useState('');

  const customer = data.customers.find((c) => c.id === customerId) ?? null;
  const bankPaise = parseRupees(bank);
  const suggestedTds = customer && bankPaise !== null ? expectedTds(bankPaise, customer.tdsRatePct) : 0;
  const tds = tdsManual ?? (bankPaise !== null ? rupeesPlain(suggestedTds) : '');
  const tdsPaise = parseRupees(tds);
  const settlement = (bankPaise ?? 0) + (tdsPaise ?? 0);
  const dateOk = isValidIsoDate(date);
  const open = customer && dateOk ? openInvoices(data, customer.id, date) : [];
  const alloc = useAllocations(open, settlement);
  const existingCredit = customer ? unappliedReceipts(data, customer.id).reduce((s, u) => s + u.remaining, 0) : 0;

  function chooseCustomer(id: number | null) {
    setCustomerId(id);
    setTdsManual(null);
    alloc.resetToSuggestion();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {asof && <input type="hidden" name="asof" value={asof} />}
      <FormErrors state={state} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="customer_id" className={labelClass}>Customer *</label>
          <select id="customer_id" name="customer_id" value={customerId ?? ''} onChange={(e) => chooseCustomer(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
            <option value="">Choose…</option>
            {data.customers.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}{c.isActive ? '' : ' (inactive)'}</option>)}
          </select>
          <FieldError state={state} name="customer_id" />
        </div>
        <div>
          <label htmlFor="receipt_date" className={labelClass}>Receipt date *</label>
          <input id="receipt_date" name="receipt_date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          <FieldError state={state} name="receipt_date" />
        </div>
        <div>
          <span className={labelClass}>Receipt number</span>
          <div className="py-1.5 text-sm tabular-nums">{dateOk ? nextNumber('receipt', data, date) : '—'}</div>
        </div>
        <div>
          <label htmlFor="bank_amount" className={labelClass}>Bank amount (₹) *</label>
          <input id="bank_amount" name="bank_amount" inputMode="decimal" value={bank} onChange={(e) => setBank(e.target.value)} className={inputClass} placeholder="81000.00" />
          <FieldError state={state} name="bank_amount" />
        </div>
        <div>
          <label htmlFor="tds_amount" className={labelClass}>TDS deducted (₹) *</label>
          <input id="tds_amount" name="tds_amount" inputMode="decimal" value={tds} onChange={(e) => setTdsManual(e.target.value)} className={inputClass} placeholder="0.00" />
          <p className="mt-1 text-xs text-slate-500">
            {customer ? `Pre-filled at ${customer.tdsRatePct}% of the taxable value. Save what was actually deducted.` : 'Choose a customer to pre-fill.'}
            {tdsManual !== null && (
              <button type="button" onClick={() => setTdsManual(null)} className="ml-1 text-blue-700 underline">Use {formatMoney(suggestedTds)}</button>
            )}
          </p>
          <FieldError state={state} name="tds_amount" />
        </div>
        <div>
          <span className={labelClass}>Settlement value (bank + TDS)</span>
          <div className="py-1.5 text-sm font-semibold tabular-nums">{formatMoney(settlement)}</div>
        </div>
        <div>
          <label htmlFor="mode" className={labelClass}>Mode *</label>
          <select id="mode" name="mode" value={mode} onChange={(e) => setMode(e.target.value)} className={inputClass}>
            {RECEIPT_MODES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="reference" className={labelClass}>Reference (UTR / UPI / cheque no.) *</label>
          <input id="reference" name="reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} className={inputClass} />
          <FieldError state={state} name="reference" />
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 p-4">
        <h2 className="mb-1 text-sm font-semibold">Allocate to open invoices</h2>
        <p className="mb-3 text-xs text-slate-500">
          Suggested oldest first, by due date. Allocations are dated the receipt date. Anything not allocated stays as unapplied credit.
        </p>
        {customer ? (
          <AllocationTable open={open} alloc={alloc} available={settlement} emptyText="This customer has no open invoices dated on or before the receipt date. The whole amount will be unapplied credit." />
        ) : (
          <p className="text-sm text-slate-500">Choose a customer to see their open invoices.</p>
        )}
        {existingCredit > 0 && (
          <p className="mt-3 text-xs text-amber-800">
            This customer already has {formatMoney(existingCredit)} of unapplied credit from earlier receipts. Allocate it from the customer page.
          </p>
        )}
      </section>

      <button type="submit" disabled={pending || alloc.unapplied < 0 || alloc.invalid} className={buttonClass('primary')}>
        {pending ? 'Saving…' : 'Save receipt and allocations'}
      </button>
    </form>
  );
}
