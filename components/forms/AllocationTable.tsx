'use client';

import { useState } from 'react';
import { suggestAllocation, type OpenInvoice } from '@/lib/ar/rules';
import type { Paise } from '@/lib/ar/types';
import { formatDate, formatMoney, parseRupees, rupeesPlain } from '@/lib/format';
import { inputClass } from '../FormBits';

/**
 * Editable allocation lines (R6). Until the user edits a line, the amounts follow the
 * oldest-first suggestion for `available`; "Use suggestion" goes back to it.
 */
export function useAllocations(open: OpenInvoice[], available: Paise) {
  const [manual, setManual] = useState<Record<number, string> | null>(null);
  const suggested: Record<number, string> = {};
  for (const l of suggestAllocation(open, available)) suggested[l.invoiceId] = rupeesPlain(l.amount);
  const values = manual ?? suggested;

  let allocated = 0;
  let invalid = false;
  for (const o of open) {
    const raw = values[o.invoice.id] ?? '';
    if (raw.trim() === '') continue;
    const p = parseRupees(raw);
    if (p === null) invalid = true;
    else allocated += p;
  }
  return {
    values,
    isManual: manual !== null,
    setLine: (id: number, v: string) => setManual({ ...values, [id]: v }),
    resetToSuggestion: () => setManual(null),
    allocated,
    invalid,
    unapplied: available - allocated,
  };
}

export function AllocationTable({ open, alloc, available, emptyText }: {
  open: OpenInvoice[];
  alloc: ReturnType<typeof useAllocations>;
  available: Paise;
  emptyText: string;
}) {
  if (!open.length) return <p className="py-2 text-sm text-slate-500">{emptyText}</p>;
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:text-slate-500">
          <thead>
            <tr><th>Invoice</th><th>Date</th><th>Due</th><th className="num">Open</th><th className="num w-40">Allocate (₹)</th></tr>
          </thead>
          <tbody>
            {open.map((o) => {
              const raw = alloc.values[o.invoice.id] ?? '';
              const p = raw.trim() === '' ? 0 : parseRupees(raw);
              const bad = p === null || p > o.remaining;
              return (
                <tr key={o.invoice.id}>
                  <td className="whitespace-nowrap">{o.invoice.invoiceNo}{o.invoice.isDisputed && <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-900">Disputed</span>}</td>
                  <td>{formatDate(o.invoice.invoiceDate)}</td>
                  <td>{formatDate(o.invoice.dueDate)}</td>
                  <td className="num">{formatMoney(o.remaining)}</td>
                  <td className="num">
                    <input
                      name={`alloc_${o.invoice.id}`}
                      inputMode="decimal"
                      aria-label={`Allocate to ${o.invoice.invoiceNo}`}
                      value={raw}
                      onChange={(e) => alloc.setLine(o.invoice.id, e.target.value)}
                      className={`${inputClass} text-right ${bad ? 'border-red-400 bg-red-50' : ''}`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" onClick={alloc.resetToSuggestion} disabled={!alloc.isManual} className="text-blue-700 underline disabled:text-slate-400 disabled:no-underline">
          Use oldest-first suggestion
        </button>
        <div className="space-x-4 text-right">
          <span>To allocate: <strong>{formatMoney(available)}</strong></span>
          <span>Allocated: <strong>{formatMoney(alloc.allocated)}</strong></span>
          <span className={alloc.unapplied < 0 ? 'text-red-700' : ''}>
            Left unapplied: <strong>{formatMoney(alloc.unapplied)}</strong>
          </span>
        </div>
      </div>
      {alloc.unapplied < 0 && <p className="text-sm text-red-700">The allocations are more than the amount available.</p>}
      {alloc.invalid && <p className="text-sm text-red-700">One of the amounts is not a valid rupee amount.</p>}
    </div>
  );
}
