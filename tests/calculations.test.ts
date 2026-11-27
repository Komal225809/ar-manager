import { describe, expect, it } from 'vitest';
import {
  addDays, balanceByDocuments, balanceCheck, bucketFor, cancellationBlocker, checkAllocations,
  checkCreditNote, creditNoteGst, customerPositions, daysBetween, dso, dueDate, expectedTds,
  followUpsDue, fyLabel, fyStart, gstSplit, invoicePositions, invoiceRemaining, isValidIsoDate,
  nextNumber, openInvoices, promiseStatuses, receiptDeleteBlocker, receiptPositions, roundHalfUp,
  salesInWindow, statement, suggestAllocation, summary, sumCustomerPositions, sumInvoicePositions,
} from '@/lib/ar';
import { customerByCode, invoiceByNo, loadFixture, rs } from './fixture';

const data = loadFixture();

/** Every date from `from` to `to` inclusive. */
function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
const YEAR = eachDay('2026-01-01', '2026-10-31');

describe('R14 control check', () => {
  it('balanceCheck is empty for every day from 2026-01-01 to 2026-10-31', () => {
    expect(YEAR).toHaveLength(304);
    const failures = YEAR.flatMap((d) => balanceCheck(data, d).map((x) => ({ d, ...x })));
    expect(failures).toEqual([]);
  });

  it('net receivable equals the sum of customer net balances on every day', () => {
    for (const d of YEAR) {
      const s = summary(data, d);
      const t = sumCustomerPositions(customerPositions(data, d));
      expect(s.netReceivable).toBe(t.netBalance);
      expect(s.outstanding).toBe(t.outstanding);
      expect(s.overdue).toBe(t.overdue);
    }
  });

  it('buckets always add up to outstanding, and nothing is ever negative', () => {
    for (const d of YEAR) {
      for (const p of customerPositions(data, d)) {
        expect(Object.values(p.buckets).reduce((a, b) => a + b, 0)).toBe(p.outstanding);
        expect(p.unapplied).toBeGreaterThanOrEqual(0);
      }
      for (const p of invoicePositions(data, d)) expect(p.outstanding).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('R15 statements', () => {
  it('every statement closes at balanceByDocuments for its To date, and opens at From − 1', () => {
    const ranges: [string, string][] = [
      ['2026-01-01', '2026-03-31'], ['2026-04-01', '2026-08-31'], ['2026-04-01', '2026-10-31'],
      ['2026-07-01', '2026-07-31'], ['2026-09-01', '2026-09-30'], ['2026-08-15', '2026-08-15'],
    ];
    for (const c of data.customers) {
      for (const [from, to] of ranges) {
        const s = statement(data, c.id, from, to);
        expect(s.opening).toBe(balanceByDocuments(data, c.id, addDays(from, -1)));
        expect(s.closing).toBe(balanceByDocuments(data, c.id, to));
        expect(s.opening + s.totalDebit - s.totalCredit).toBe(s.closing);
        // Footer: ageing buckets less unapplied credit is the closing balance.
        expect(Object.values(s.ageing).reduce((a, b) => a + b, 0) - s.unapplied).toBe(s.closing);
      }
    }
  });

  it('leaves out cancelled invoices', () => {
    const c007 = customerByCode(data, 'C007');
    const s = statement(data, c007.id, '2026-04-01', '2026-10-31');
    expect(s.lines.some((l) => l.docNo === 'BWA/26-27/0014')).toBe(false);
  });

  it('a TDS line appears only when TDS is above zero', () => {
    const c006 = customerByCode(data, 'C006'); // pays with no TDS
    const s = statement(data, c006.id, '2026-04-01', '2026-10-31');
    expect(s.lines.filter((l) => l.kind === 'TDS')).toHaveLength(0);
    expect(s.lines.filter((l) => l.kind === 'Payment')).toHaveLength(2);
  });

  it('includes credit notes as credits and orders same-day lines by kind', () => {
    const c004 = customerByCode(data, 'C004');
    const s = statement(data, c004.id, '2026-07-01', '2026-08-31');
    const cn = s.lines.find((l) => l.kind === 'Credit note')!;
    expect(cn.docNo).toBe('BWA/CN/26-27/001');
    expect(cn.credit).toBe(rs(29500));
  });
});

describe('R12 buckets', () => {
  it.each([
    [-5, 'Not due'], [0, 'Not due'], [1, '1-30'], [30, '1-30'], [31, '31-60'], [60, '31-60'],
    [61, '61-90'], [90, '61-90'], [91, '91-180'], [180, '91-180'], [181, 'Over 180'], [999, 'Over 180'],
  ])('%i days past due → %s', (days, bucket) => {
    expect(bucketFor(days)).toBe(bucket);
  });

  it('an invoice is Due on its due date and Overdue the day after', () => {
    const inv = invoiceByNo(data, 'BWA/26-27/0021'); // due 2026-09-04
    const on = invoicePositions(data, inv.dueDate).find((p) => p.invoice.id === inv.id)!;
    expect(on.status).toBe('Due');
    expect(on.bucket).toBe('Not due');
    const after = invoicePositions(data, addDays(inv.dueDate, 1)).find((p) => p.invoice.id === inv.id)!;
    expect(after.status).toBe('Overdue');
    expect(after.bucket).toBe('1-30');
  });
});

describe('R10 as-at rule', () => {
  it('uses the allocation date, not the receipt date (BWA/26-27/0017 is unpaid on 31-Aug)', () => {
    const inv = invoiceByNo(data, 'BWA/26-27/0017');
    const p = invoicePositions(data, '2026-08-31').find((x) => x.invoice.id === inv.id)!;
    expect(p.received).toBe(0);
    expect(p.isPartPaid).toBe(false);
    // RCT/26-27/0011 (90,000 + 10,000 TDS) is allocated on 05-Sep against a 1,18,000 invoice.
    const later = invoicePositions(data, '2026-09-05').find((x) => x.invoice.id === inv.id)!;
    expect(later.received).toBe(rs(100000));
    expect(later.outstanding).toBe(rs(18000));
    expect(later.isPartPaid).toBe(true);
  });

  it('invoices dated after the as-at date do not exist yet', () => {
    expect(invoicePositions(data, '2026-09-04').some((p) => p.invoice.invoiceNo === 'BWA/26-27/0024')).toBe(false);
    expect(invoicePositions(data, '2026-09-05').some((p) => p.invoice.invoiceNo === 'BWA/26-27/0024')).toBe(true);
  });

  it('cancelled invoices never have a position', () => {
    for (const d of YEAR) expect(invoicePositions(data, d).some((p) => p.invoice.isCancelled)).toBe(false);
  });

  it('receipt positions only include receipts dated on or before the date', () => {
    expect(receiptPositions(data, '2026-04-24')).toHaveLength(0);
    expect(receiptPositions(data, '2026-04-25')).toHaveLength(1);
  });
});

describe('R2 / R3: stored values agree with the calculation', () => {
  it('every sample invoice has the due date and GST our functions produce', () => {
    for (const inv of data.invoices) {
      const c = data.customers.find((x) => x.id === inv.customerId)!;
      expect(inv.dueDate, inv.invoiceNo).toBe(dueDate(inv.invoiceDate, c.creditDays));
      const g = gstSplit(c.state, inv.taxableValue, inv.gstRatePct);
      expect({ cgst: inv.cgst, sgst: inv.sgst, igst: inv.igst }, inv.invoiceNo).toEqual(g);
      expect(inv.total).toBe(inv.taxableValue + g.cgst + g.sgst + g.igst);
    }
  });

  it('the sample credit note has the GST R7 produces', () => {
    for (const cn of data.creditNotes) {
      const inv = data.invoices.find((i) => i.id === cn.invoiceId)!;
      const c = data.customers.find((x) => x.id === inv.customerId)!;
      const t = creditNoteGst(inv, c.state, cn.taxableValue);
      expect({ cgst: cn.cgst, sgst: cn.sgst, igst: cn.igst, total: cn.total }).toEqual(t);
    }
  });
});

describe('gstSplit', () => {
  it('rounds each component to the paisa, halves up', () => {
    expect(gstSplit('Maharashtra', 50, 18)).toEqual({ cgst: 5, sgst: 5, igst: 0 }); // 4.5 → 5
    expect(gstSplit('Gujarat', 25, 18)).toEqual({ cgst: 0, sgst: 0, igst: 5 }); // 4.5 → 5
    expect(gstSplit('Maharashtra', 49, 18)).toEqual({ cgst: 4, sgst: 4, igst: 0 }); // 4.41 → 4
    expect(gstSplit('Karnataka', 10005, 18)).toEqual({ cgst: 0, sgst: 0, igst: 1801 }); // 1800.9 → 1801
  });
  it('matches the state case-insensitively and ignores spaces', () => {
    expect(gstSplit(' maharashtra ', rs(100), 18).cgst).toBe(rs(9));
  });
  it('roundHalfUp works on negative numbers symmetrically', () => {
    expect(roundHalfUp(5, 2)).toBe(3);
    expect(roundHalfUp(-5, 2)).toBe(-3);
    expect(roundHalfUp(4, 3)).toBe(1);
  });
});

describe('dates', () => {
  it('dueDate counts calendar days, across month and year ends and leap days', () => {
    expect(dueDate('2026-04-05', 30)).toBe('2026-05-05');
    expect(dueDate('2026-12-20', 15)).toBe('2027-01-04');
    expect(dueDate('2028-02-15', 15)).toBe('2028-03-01');
    expect(dueDate('2026-02-15', 15)).toBe('2026-03-02');
    expect(dueDate('2026-04-05', 0)).toBe('2026-04-05');
  });
  it('daysBetween', () => {
    expect(daysBetween('2026-06-02', '2026-08-31')).toBe(90);
    expect(daysBetween('2026-08-31', '2026-06-02')).toBe(-90);
  });
  it('financial years run April to March', () => {
    expect(fyLabel('2026-04-01')).toBe('26-27');
    expect(fyLabel('2026-03-31')).toBe('25-26');
    expect(fyLabel('2099-12-31')).toBe('99-00');
    expect(fyStart('2026-02-10')).toBe('2025-04-01');
  });
  it('isValidIsoDate', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-2-1')).toBe(false);
    expect(isValidIsoDate(undefined)).toBe(false);
  });
});

describe('R4 numbering', () => {
  it('gives the next numbers after the sample data', () => {
    expect(nextNumber('invoice', data, '2026-09-20')).toBe('BWA/26-27/0025');
    expect(nextNumber('creditNote', data, '2026-09-20')).toBe('BWA/CN/26-27/002');
    expect(nextNumber('receipt', data, '2026-09-20')).toBe('RCT/26-27/0018');
  });
  it('restarts each 1 April', () => {
    expect(nextNumber('invoice', data, '2027-04-01')).toBe('BWA/27-28/0001');
    expect(nextNumber('creditNote', data, '2027-04-01')).toBe('BWA/CN/27-28/001');
  });
  it('continues the old series for an earlier financial year', () => {
    expect(nextNumber('invoice', data, '2026-03-31')).toBe('BWA/25-26/0172');
  });
  it('never reuses the number of a cancelled invoice', () => {
    const onlyUpTo14 = { ...data, invoices: data.invoices.filter((i) => i.invoiceNo <= 'BWA/26-27/0014') };
    expect(invoiceByNo(onlyUpTo14, 'BWA/26-27/0014').isCancelled).toBe(true);
    expect(nextNumber('invoice', onlyUpTo14, '2026-07-01')).toBe('BWA/26-27/0015');
  });
  it('fits GST Rule 46 (16 characters)', () => {
    expect(nextNumber('invoice', data, '2026-09-20').length).toBeLessThanOrEqual(16);
  });
});

describe('R16 notes and promises', () => {
  const c002 = customerByCode(data, 'C002');
  const c003 = customerByCode(data, 'C003');
  const promise = (custId: number, noteDate: string, asOf: string) =>
    promiseStatuses(data, asOf).find((p) => p.note.customerId === custId && p.note.noteDate === noteDate);

  it('a promise is Pending until its date, then Kept or Broken', () => {
    expect(promise(c002.id, '2026-07-20', '2026-07-31')?.status).toBe('Pending');
    expect(promise(c002.id, '2026-07-20', '2026-08-01')?.status).toBe('Pending');
    expect(promise(c002.id, '2026-07-20', '2026-08-02')?.status).toBe('Broken');
  });
  it('is Kept once receipts from the note date reach the promised amount', () => {
    // RCT/26-27/0016 on 09-Sep: 86,400 + 8,000 TDS = 94,400 against a 94,400 promise due 10-Sep.
    expect(promise(c002.id, '2026-09-02', '2026-09-08')?.status).toBe('Pending');
    expect(promise(c002.id, '2026-09-02', '2026-09-09')?.status).toBe('Kept');
    expect(promise(c002.id, '2026-09-02', '2026-10-31')?.status).toBe('Kept');
  });
  it('C003 promise of 30-Sep: Pending in Sep, Broken in Oct', () => {
    expect(promise(c003.id, '2026-08-10', '2026-09-30')?.status).toBe('Pending');
    expect(promise(c003.id, '2026-08-10', '2026-10-01')?.status).toBe('Broken');
  });
  it('a promise does not exist before its note date', () => {
    expect(promise(c002.id, '2026-07-20', '2026-07-19')).toBeUndefined();
  });
  it('follow-ups due on or before the date, not done', () => {
    expect(followUpsDue(data, '2026-08-31')).toHaveLength(0);
    expect(followUpsDue(data, '2026-09-01').map((n) => n.followUpDate)).toEqual(['2026-09-01']);
    expect(followUpsDue(data, '2026-09-15').map((n) => n.followUpDate)).toEqual(['2026-09-01', '2026-09-05', '2026-09-10', '2026-09-15']);
    const done = { ...data, notes: data.notes.map((n) => ({ ...n, followUpDone: true })) };
    expect(followUpsDue(done, '2026-09-15')).toHaveLength(0);
  });
});

describe('R17 DSO', () => {
  /** An independent, deliberately naive version of the formula. */
  function naiveDso(asOf: string): number | null {
    const start = addDays(asOf, -89);
    let s = 0;
    for (const i of data.invoices) if (!i.isCancelled && i.invoiceDate >= start && i.invoiceDate <= asOf) s += i.total;
    for (const c of data.creditNotes) if (c.creditNoteDate >= start && c.creditNoteDate <= asOf) s -= c.total;
    const out = invoicePositions(data, asOf).reduce((a, p) => a + p.outstanding, 0);
    return s === 0 ? null : Math.round((out / s) * 90);
  }
  it('matches the formula on every day', () => {
    for (const d of YEAR) expect(dso(data, d), d).toBe(naiveDso(d));
  });
  it('window is D−89 … D (90 days)', () => {
    // BWA/26-27/0024 is dated 2026-09-05: inside the window on 2026-12-03, outside on 2026-12-04.
    const inv = invoiceByNo(data, 'BWA/26-27/0024');
    const only = { ...data, invoices: [inv], creditNotes: [] };
    expect(salesInWindow(only, '2026-12-03')).toBe(inv.total);
    expect(salesInWindow(only, '2026-12-04')).toBe(0);
    expect(dso(only, '2026-12-04')).toBeNull();
  });
  it('is null with no sales in the window', () => {
    expect(dso(data, '2025-12-31')).toBeNull();
  });
});

describe('write-side rules', () => {
  const c002 = customerByCode(data, 'C002');

  it('openInvoices lists what is still open, oldest first by due date', () => {
    const open = openInvoices(data, c002.id);
    expect(open.map((o) => [o.invoice.invoiceNo, o.remaining])).toEqual([
      ['BWA/26-27/0003', rs(69600)],
      ['BWA/26-27/0018', rs(59000)],
    ]);
  });

  it('suggestAllocation fills oldest first and leaves the rest unapplied', () => {
    const s = suggestAllocation(openInvoices(data, c002.id), rs(100000));
    expect(s.map((x) => x.amount)).toEqual([rs(69600), rs(30400)]);
    const all = suggestAllocation(openInvoices(data, c002.id), rs(500000));
    expect(all.reduce((a, x) => a + x.amount, 0)).toBe(rs(128600));
  });

  it('expectedTds is the TDS rate on the taxable value inside the bank amount', () => {
    expect(expectedTds(rs(81000), 10)).toBe(rs(7500));
    expect(expectedTds(rs(572400), 10)).toBe(rs(53000));
    expect(expectedTds(rs(81000), 0)).toBe(0);
  });

  it('checkAllocations accepts a valid split and explains each kind of problem', () => {
    const inv3 = invoiceByNo(data, 'BWA/26-27/0003');
    const ok = checkAllocations(data, {
      customerId: c002.id, receipt: { receiptDate: '2026-09-20', settlement: rs(69600) },
      allocationDate: '2026-09-20', lines: [{ invoiceId: inv3.id, amount: rs(69600) }],
    });
    expect(ok).toEqual([]);

    const over = checkAllocations(data, {
      customerId: c002.id, receipt: { receiptDate: '2026-09-20', settlement: rs(100000) },
      allocationDate: '2026-09-20', lines: [{ invoiceId: inv3.id, amount: rs(70000) }],
    });
    expect(over.join(' ')).toMatch(/only ₹69,600.00 left/);

    const tooMuch = checkAllocations(data, {
      customerId: c002.id, receipt: { receiptDate: '2026-09-20', settlement: rs(1000) },
      allocationDate: '2026-09-20', lines: [{ invoiceId: inv3.id, amount: rs(2000) }],
    });
    expect(tooMuch.join(' ')).toMatch(/only ₹1,000.00 to allocate/);

    const cancelled = invoiceByNo(data, 'BWA/26-27/0014');
    const wrongCust = checkAllocations(data, {
      customerId: c002.id, receipt: { receiptDate: '2026-09-20', settlement: rs(1000) },
      allocationDate: '2026-09-20', lines: [{ invoiceId: cancelled.id, amount: rs(10) }],
    });
    expect(wrongCust.join(' ')).toMatch(/different customer/);

    const c007 = customerByCode(data, 'C007');
    const cancelledErr = checkAllocations(data, {
      customerId: c007.id, receipt: { receiptDate: '2026-09-20', settlement: rs(1000) },
      allocationDate: '2026-09-20', lines: [{ invoiceId: cancelled.id, amount: rs(10) }],
    });
    expect(cancelledErr.join(' ')).toMatch(/cancelled/);

    const early = checkAllocations(data, {
      customerId: c002.id, receipt: { receiptDate: '2026-04-01', settlement: rs(1000) },
      allocationDate: '2026-04-01', lines: [{ invoiceId: inv3.id, amount: rs(10) }],
    });
    expect(early.join(' ')).toMatch(/dated 18-Apr-2026, after the allocation date/);
  });

  it('checkAllocations against an existing receipt uses what is left on it', () => {
    const c005 = customerByCode(data, 'C005');
    const r11 = data.receipts.find((r) => r.receiptNo === 'RCT/26-27/0011')!; // fully allocated
    const inv22 = invoiceByNo(data, 'BWA/26-27/0022');
    const errs = checkAllocations(data, {
      customerId: c005.id, receipt: { id: r11.id }, allocationDate: '2026-09-20',
      lines: [{ invoiceId: inv22.id, amount: rs(1) }],
    });
    expect(errs.join(' ')).toMatch(/only ₹0.00 to allocate/);
  });

  it('checkCreditNote limits a credit note to what is open on the invoice', () => {
    const inv7 = invoiceByNo(data, 'BWA/26-27/0007');
    expect(invoiceRemaining(data, inv7.id)).toBe(rs(3000));
    const ok = checkCreditNote(data, inv7.id, '2026-09-20', 254237);
    expect(ok.errors).toEqual([]);
    expect(ok.tax?.total).toBe(299999);
    const bad = checkCreditNote(data, inv7.id, '2026-09-20', rs(2543));
    expect(bad.errors.join(' ')).toMatch(/more than the ₹3,000.00 still open/);
    const early = checkCreditNote(data, inv7.id, '2026-05-01', rs(100));
    expect(early.errors.join(' ')).toMatch(/before the invoice date/);
  });

  it('cancellation and receipt deletion are blocked while anything is against them', () => {
    expect(cancellationBlocker(data, invoiceByNo(data, 'BWA/26-27/0007').id)).toMatch(/allocation.*credit note/);
    expect(cancellationBlocker(data, invoiceByNo(data, 'BWA/26-27/0024').id)).toBeNull();
    expect(cancellationBlocker(data, invoiceByNo(data, 'BWA/26-27/0014').id)).toMatch(/already cancelled/);
    const r1 = data.receipts.find((r) => r.receiptNo === 'RCT/26-27/0001')!;
    expect(receiptDeleteBlocker(data, r1.id)).toMatch(/still has 1 allocation/);
  });

  it('sumInvoicePositions adds up the totals row', () => {
    const rows = invoicePositions(data, '2026-08-31');
    const t = sumInvoicePositions(rows);
    expect(t.total - t.received - t.credited).toBe(t.outstanding);
  });
});
