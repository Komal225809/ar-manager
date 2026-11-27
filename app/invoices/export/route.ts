import { filterInvoiceRows, invoiceListTotals, invoiceRows, INVOICE_SORTS, sortRows } from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { parseAsOf } from '@/lib/asof';
import { csvResponse, toCsv } from '@/lib/csv';
import { parseInvoiceFilters } from '@/lib/filters';
import { rupeesPlain } from '@/lib/format';

/** CSV export of the invoice list, with the same filters and figures as the screen. */
export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const asof = parseAsOf(sp.get('asof'));
  const f = parseInvoiceFilters((k) => (sp.get(k) ?? '').trim());
  const data = await loadArData();
  const rows = sortRows(filterInvoiceRows(invoiceRows(data, asof), f), INVOICE_SORTS[f.sort], f.dir);
  const t = invoiceListTotals(rows);

  const csv = toCsv([
    ['As at', asof],
    [],
    ['Invoice no', 'Customer code', 'Customer', 'Invoice date', 'Due date', 'Description', 'Taxable value', 'CGST', 'SGST', 'IGST',
      'Total', 'Received', 'Credited', 'Outstanding', 'Status', 'Days late', 'Part-paid', 'Disputed', 'Bucket'],
    ...rows.map((r) => {
      const cancelled = r.status === 'Cancelled';
      return [
        r.invoice.invoiceNo, r.customer.code, r.customer.name, r.invoice.invoiceDate, r.invoice.dueDate, r.invoice.description,
        rupeesPlain(r.invoice.taxableValue), rupeesPlain(r.invoice.cgst), rupeesPlain(r.invoice.sgst), rupeesPlain(r.invoice.igst),
        rupeesPlain(r.invoice.total),
        cancelled ? '' : rupeesPlain(r.received), cancelled ? '' : rupeesPlain(r.credited), cancelled ? '' : rupeesPlain(r.outstanding),
        r.status, r.daysLate ?? '', r.isPartPaid ? 'Yes' : 'No', r.invoice.isDisputed ? 'Yes' : 'No', r.bucket ?? '',
      ];
    }),
    ['Total (excluding cancelled)', '', '', '', '', '', '', '', '', '', rupeesPlain(t.total), rupeesPlain(t.received), rupeesPlain(t.credited), rupeesPlain(t.outstanding)],
  ]);
  return csvResponse(csv, `Invoices_as_at_${asof}.csv`);
}
