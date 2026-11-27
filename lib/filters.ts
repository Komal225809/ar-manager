import { isValidIsoDate } from './ar/dates';
import { INVOICE_SORTS, INVOICE_STATUS_FILTERS, type InvoiceFilters, type InvoiceStatusFilter, type SortDir } from './ar/lists';
import { BUCKETS, type Bucket } from './ar/positions';

/** Reads the invoice-list filters from query parameters; the page and the CSV export share it. */
export function parseInvoiceFilters(get: (k: string) => string): InvoiceFilters & { sort: string; dir: SortDir } {
  const status = get('status');
  const disputed = get('disputed');
  const bucket = get('bucket');
  const customer = Number(get('customer'));
  const sort = get('sort');
  return {
    q: get('q'),
    customerId: Number.isInteger(customer) && customer > 0 ? customer : null,
    status: (INVOICE_STATUS_FILTERS as readonly string[]).includes(status) ? (status as InvoiceStatusFilter) : '',
    disputed: disputed === 'yes' || disputed === 'no' ? disputed : '',
    from: isValidIsoDate(get('from')) ? get('from') : '',
    to: isValidIsoDate(get('to')) ? get('to') : '',
    bucket: (BUCKETS as readonly string[]).includes(bucket) ? (bucket as Bucket) : '',
    sort: sort in INVOICE_SORTS ? sort : 'date',
    dir: get('dir') === 'asc' ? 'asc' : get('dir') === 'desc' ? 'desc' : sort in INVOICE_SORTS ? 'asc' : 'desc',
  };
}

/** The filters as query parameters (for links that keep them). */
export function invoiceFilterParams(f: ReturnType<typeof parseInvoiceFilters>) {
  return {
    q: f.q, customer: f.customerId ?? '', status: f.status, disputed: f.disputed,
    from: f.from, to: f.to, bucket: f.bucket, sort: f.sort, dir: f.dir,
  };
}
