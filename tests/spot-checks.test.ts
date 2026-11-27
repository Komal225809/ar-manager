import { describe, expect, it } from 'vitest';
import {
  balanceByDocuments, balanceCheck, customerPosition, dueDate, gstSplit, invoicePositions,
  promiseStatuses, statement,
} from '@/lib/ar';
import { formatBalance, formatDate } from '@/lib/format';
import { customerByCode, invoiceByNo, loadFixture, rs } from './fixture';

/** The ten spot checks from docs/BRIEF.md Part 1. */
const data = loadFixture();

const positionOf = (no: string, asOf: string) => {
  const inv = invoiceByNo(data, no);
  const p = invoicePositions(data, asOf).find((x) => x.invoice.id === inv.id);
  if (!p) throw new Error(`${no} has no position as at ${asOf}`);
  return p;
};

describe('Brief spot checks', () => {
  it('1. BWA/26-27/0001 (C001, Maharashtra): CGST 6,750 + SGST 6,750, total 88,500, due 05-May-2026', () => {
    const inv = invoiceByNo(data, 'BWA/26-27/0001');
    const c = customerByCode(data, 'C001');
    const g = gstSplit(c.state, inv.taxableValue, inv.gstRatePct);
    expect(g).toEqual({ cgst: rs(6750), sgst: rs(6750), igst: 0 });
    expect(inv.taxableValue + g.cgst + g.sgst + g.igst).toBe(rs(88500));
    expect(inv.total).toBe(rs(88500));
    expect(formatDate(dueDate(inv.invoiceDate, c.creditDays))).toBe('05-May-2026');
    expect(inv.dueDate).toBe('2026-05-05');
  });

  it('2. BWA/26-27/0002 (C007, Telangana): IGST 63,000, total 4,13,000', () => {
    const inv = invoiceByNo(data, 'BWA/26-27/0002');
    const c = customerByCode(data, 'C007');
    const g = gstSplit(c.state, inv.taxableValue, inv.gstRatePct);
    expect(g).toEqual({ cgst: 0, sgst: 0, igst: rs(63000) });
    expect(inv.taxableValue + g.igst).toBe(rs(413000));
    expect(inv.total).toBe(rs(413000));
  });

  it('3. BWA/26-27/0003 as at 31-Aug-2026: 69,600 outstanding, Overdue · part-paid, 90 days, 61–90', () => {
    const p = positionOf('BWA/26-27/0003', '2026-08-31');
    expect(p.outstanding).toBe(rs(69600));
    expect(p.status).toBe('Overdue');
    expect(p.isPartPaid).toBe(true);
    expect(p.daysPastDue).toBe(90);
    expect(p.bucket).toBe('61-90');
  });

  it('4. BWA/26-27/0021: Due 88,500 on 31-Aug; Overdue 2 days 88,500 on 06-Sep; Paid on 15-Sep', () => {
    const a = positionOf('BWA/26-27/0021', '2026-08-31');
    expect(a.status).toBe('Due');
    expect(a.outstanding).toBe(rs(88500));
    const b = positionOf('BWA/26-27/0021', '2026-09-06');
    expect(b.status).toBe('Overdue');
    expect(b.daysPastDue).toBe(2);
    expect(b.outstanding).toBe(rs(88500));
    const c = positionOf('BWA/26-27/0021', '2026-09-15');
    expect(c.status).toBe('Paid');
    expect(c.outstanding).toBe(0);
    expect(c.bucket).toBeNull();
  });

  it('5. C005 as at 31-Aug-2026: outstanding 1,88,800, unapplied 1,00,000, net 88,800 Dr', () => {
    const p = customerPosition(data, customerByCode(data, 'C005').id, '2026-08-31')!;
    expect(p.outstanding).toBe(rs(188800));
    expect(p.unapplied).toBe(rs(100000));
    expect(p.netBalance).toBe(rs(88800));
    expect(formatBalance(p.netBalance)).toBe('₹88,800.00 Dr');
  });

  it('6. C005 as at 12-Jul-2026: net 1,00,000 Cr (advance received)', () => {
    const p = customerPosition(data, customerByCode(data, 'C005').id, '2026-07-12')!;
    expect(p.outstanding).toBe(0);
    expect(p.netBalance).toBe(rs(-100000));
    expect(formatBalance(p.netBalance)).toBe('₹1,00,000.00 Cr');
  });

  it('7. BWA/26-27/0007 as at 31-Aug-2026: outstanding 3,000 (CN 29,500; receipt 2,40,000 + 22,500 TDS)', () => {
    const p = positionOf('BWA/26-27/0007', '2026-08-31');
    expect(p.credited).toBe(rs(29500));
    expect(p.received).toBe(rs(240000 + 22500));
    expect(p.outstanding).toBe(rs(3000));
    expect(p.isPartPaid).toBe(true);
  });

  it('8. Statement C002, 01-Apr-2026 to 31-Aug-2026: opening 70,800 Dr, closing 2,23,000 Dr, 7 lines', () => {
    const c = customerByCode(data, 'C002');
    const s = statement(data, c.id, '2026-04-01', '2026-08-31');
    expect(s.opening).toBe(rs(70800));
    expect(s.closing).toBe(rs(223000));
    expect(s.lines).toHaveLength(7);
    expect(s.closing).toBe(balanceByDocuments(data, c.id, '2026-08-31'));
    expect(s.lines.map((l) => `${l.date} ${l.kind} ${l.docNo}`)).toEqual([
      '2026-04-18 Invoice BWA/26-27/0003',
      '2026-05-20 Payment RCT/26-27/0005',
      '2026-05-20 TDS RCT/26-27/0005',
      '2026-05-22 Invoice BWA/26-27/0009',
      '2026-06-15 Payment RCT/26-27/0007',
      '2026-06-15 TDS RCT/26-27/0007',
      '2026-07-20 Invoice BWA/26-27/0018',
    ]);
    expect(s.lines.at(-1)!.balance).toBe(s.closing);
  });

  it('9. Promise noted by C002 on 20-Jul-2026, as at 31-Aug-2026: Broken', () => {
    const c = customerByCode(data, 'C002');
    const p = promiseStatuses(data, '2026-08-31').find((x) => x.note.customerId === c.id && x.note.noteDate === '2026-07-20');
    expect(p?.status).toBe('Broken');
  });

  it('10. Control check (R14) on the spot-check dates: no differences', () => {
    for (const d of ['2026-07-12', '2026-08-31', '2026-09-06', '2026-09-15']) {
      expect(balanceCheck(data, d)).toEqual([]);
    }
  });
});
