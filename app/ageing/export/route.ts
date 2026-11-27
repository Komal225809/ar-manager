import { BUCKETS, customerPositions, sumCustomerPositions } from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { parseAsOf } from '@/lib/asof';
import { csvResponse, toCsv } from '@/lib/csv';
import { bucketLabel, rupeesPlain } from '@/lib/format';

/** CSV export of the ageing-by-customer report (R12, R13). Unapplied credit has its own column. */
export async function GET(request: Request) {
  const asof = parseAsOf(new URL(request.url).searchParams.get('asof'));
  const data = await loadArData();
  const rows = customerPositions(data, asof);
  const t = sumCustomerPositions(rows);
  const csv = toCsv([
    ['Ageing as at', asof],
    [],
    ['Customer code', 'Customer', ...BUCKETS.map(bucketLabel), 'Outstanding', 'Unapplied credit', 'Net balance', 'Overdue', 'Credit limit', 'Over limit'],
    ...rows.map((p) => [
      p.customer.code, p.customer.name, ...BUCKETS.map((b) => rupeesPlain(p.buckets[b])), rupeesPlain(p.outstanding),
      rupeesPlain(p.unapplied), rupeesPlain(p.netBalance), rupeesPlain(p.overdue), rupeesPlain(p.customer.creditLimit),
      p.overLimit ? 'Yes' : 'No',
    ]),
    ['Total', '', ...BUCKETS.map((b) => rupeesPlain(t.buckets[b])), rupeesPlain(t.outstanding), rupeesPlain(t.unapplied),
      rupeesPlain(t.netBalance), rupeesPlain(t.overdue)],
  ]);
  return csvResponse(csv, `Ageing_as_at_${asof}.csv`);
}
