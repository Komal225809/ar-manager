'use client';

import { useState } from 'react';
import { isValidIsoDate, maxDate } from '@/lib/ar/dates';
import { openInvoices, unappliedReceipts } from '@/lib/ar/rules';
import type { ArData } from '@/lib/ar/types';
import { formatDate, formatMoney } from '@/lib/format';
import { FieldError, FormErrors, inputClass, labelClass, type FormAction } from '../FormBits';
import { buttonClass } from '../ui';
import { AllocationTable, useAllocations } from './AllocationTable';
import { useForm } from './useForm';

/** R6: allocate a receipt's unapplied credit to the customer's open invoices, with its own date. */
export function AllocateForm({ action, data, customerId, today }: {
  action: FormAction; data: ArData; customerId: number; today: string;
}) {
  const receipts = unappliedReceipts(data, customerId);
  const [receiptId, setReceiptId] = useState<number | null>(receipts[0]?.receipt.id ?? null);
  const chosen = receipts.find((r) => r.receipt.id === receiptId) ?? receipts[0] ?? null;
  const [date, setDate] = useState(maxDate(today, receipts[0]?.receipt.receiptDate ?? today));
  const dateOk = isValidIsoDate(date);
  const open = dateOk ? openInvoices(data, customerId, date) : [];
  const alloc = useAllocations(open, chosen?.remaining ?? 0);
  const { state, pending, onSubmit } = useForm(action, { onSuccess: () => alloc.resetToSuggestion() });

  if (!receipts.length) return <p className="text-sm text-slate-500">No unapplied credit to allocate.</p>;
  const early = chosen && dateOk && date < chosen.receipt.receiptDate;

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <FormErrors state={state} />
      <input type="hidden" name="customer_id" value={customerId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="receipt_id" className={labelClass}>Receipt *</label>
          <select id="receipt_id" name="receipt_id" value={chosen?.receipt.id ?? ''} onChange={(e) => { setReceiptId(Number(e.target.value)); alloc.resetToSuggestion(); }} className={inputClass}>
            {receipts.map((u) => (
              <option key={u.receipt.id} value={u.receipt.id}>
                {u.receipt.receiptNo} · {formatDate(u.receipt.receiptDate)} · {formatMoney(u.remaining)} unapplied
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="allocation_date" className={labelClass}>Allocation date *</label>
          <input id="allocation_date" name="allocation_date" type="date" min={chosen?.receipt.receiptDate} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          {early && <p className="mt-1 text-xs text-red-700">Cannot be before the receipt date ({formatDate(chosen!.receipt.receiptDate)}).</p>}
          <FieldError state={state} name="allocation_date" />
        </div>
      </div>
      <AllocationTable open={open} alloc={alloc} available={chosen?.remaining ?? 0} emptyText="No open invoices dated on or before the allocation date." />
      <button type="submit" disabled={pending || !open.length || alloc.unapplied < 0 || alloc.invalid || alloc.allocated <= 0} className={buttonClass('primary')}>
        {pending ? 'Saving…' : 'Allocate'}
      </button>
    </form>
  );
}
