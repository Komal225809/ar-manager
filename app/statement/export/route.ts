import { BUCKETS, statement } from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { parseAsOf } from '@/lib/asof';
import { csvResponse, toCsv } from '@/lib/csv';
import { bucketLabel, rupeesPlain } from '@/lib/format';
import { SELLER } from '@/lib/seller';
import { statementParams } from '@/lib/statement-params';

/** R15 statement as CSV: Statement_<code>_<from>_to_<to>.csv. Balances are signed (positive = Dr). */
export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const data = await loadArData();
  const { customer, from, to, error } = statementParams(data, (k) => (sp.get(k) ?? '').trim(), parseAsOf(sp.get('asof')));
  if (!customer || error) return new Response(error ?? 'Choose a customer.', { status: 400 });

  const s = statement(data, customer.id, from, to);
  const drcr = (p: number) => (p > 0 ? 'Dr' : p < 0 ? 'Cr' : '');
  const csv = toCsv([
    [SELLER.name, `${SELLER.address}, ${SELLER.state}`],
    ['Statement of account', customer.code, customer.name],
    ['From', from, 'To', to],
    [],
    ['Date', 'Type', 'Document', 'Particulars', 'Debit', 'Credit', 'Balance', 'Dr/Cr'],
    [from, '', '', 'Opening balance', '', '', rupeesPlain(Math.abs(s.opening)), drcr(s.opening)],
    ...s.lines.map((l) => [
      l.date, l.kind, l.docNo, l.description,
      l.debit ? rupeesPlain(l.debit) : '', l.credit ? rupeesPlain(l.credit) : '',
      rupeesPlain(Math.abs(l.balance)), drcr(l.balance),
    ]),
    [to, '', '', 'Closing balance', rupeesPlain(s.totalDebit), rupeesPlain(s.totalCredit), rupeesPlain(Math.abs(s.closing)), drcr(s.closing)],
    [],
    ['Closing balance by age', ...BUCKETS.map(bucketLabel), 'Unapplied credit'],
    ['', ...BUCKETS.map((b) => rupeesPlain(s.ageing[b])), rupeesPlain(s.unapplied)],
  ]);
  return csvResponse(csv, `Statement_${customer.code}_${from}_to_${to}.csv`);
}
