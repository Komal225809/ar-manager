import Link from 'next/link';
import { INVOICE_SORTS, INVOICE_STATUS_FILTERS, filterInvoiceRows, invoiceListTotals, invoiceRows, sortRows, type SortDir } from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { invoiceFilterParams, parseInvoiceFilters } from '@/lib/filters';
import { bucketLabel, formatDate, formatMoney } from '@/lib/format';
import { pageContext } from '@/lib/page';
import { href } from '@/lib/url';
import { inputClass } from '@/components/FormBits';
import { AsOfNotice, buttonClass, DateText, Empty, LinkButton, Money, PageTitle, SortTh, StatusBadges, Table } from '@/components/ui';

export default async function InvoicesPage(props: PageProps<'/invoices'>) {
  const ctx = await pageContext(props.searchParams);
  const { asof, keep, today } = ctx;
  const f = parseInvoiceFilters(ctx.get);
  const data = await loadArData();

  const rows = sortRows(filterInvoiceRows(invoiceRows(data, asof), f), INVOICE_SORTS[f.sort], f.dir);
  const totals = invoiceListTotals(rows);
  const params = invoiceFilterParams(f);
  const sortHref = (s: string, d: SortDir) => href('/invoices', keep, { ...params, sort: s, dir: d });
  const filtered = f.q || f.customerId || f.status || f.disputed || f.from || f.to || f.bucket;
  const th = (label: string, key: keyof typeof INVOICE_SORTS, num = false) => (
    <SortTh label={label} sortKey={key} current={f.sort} dir={f.dir} makeHref={sortHref} num={num} />
  );

  return (
    <div>
      <PageTitle
        title="Invoices"
        subtitle={<>Positions as at <strong>{formatDate(asof)}</strong></>}
        actions={
          <>
            <LinkButton href={href('/invoices/export', null, { ...params, asof })}>Export CSV</LinkButton>
            <LinkButton variant="primary" href={href('/invoices/new', keep, { customer: f.customerId ?? '' })}>New invoice</LinkButton>
          </>
        }
      />
      <AsOfNotice asof={asof} today={today} />

      <form action="/invoices" className="mb-4 flex flex-wrap items-end gap-2">
        {keep && <input type="hidden" name="asof" value={keep} />}
        <input type="hidden" name="sort" value={f.sort} />
        <input type="hidden" name="dir" value={f.dir} />
        <div className="w-40">
          <label htmlFor="q" className="mb-1 block text-xs font-medium text-slate-600">Invoice number</label>
          <input id="q" name="q" defaultValue={f.q} className={inputClass} placeholder="0007" />
        </div>
        <div className="w-60">
          <label htmlFor="customer" className="mb-1 block text-xs font-medium text-slate-600">Customer</label>
          <select id="customer" name="customer" defaultValue={f.customerId ?? ''} className={inputClass}>
            <option value="">All customers</option>
            {data.customers.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block text-xs font-medium text-slate-600">Status</label>
          <select id="status" name="status" defaultValue={f.status} className={inputClass}>
            <option value="">All</option>
            {INVOICE_STATUS_FILTERS.map((s) => <option key={s} value={s}>{s === 'Open' ? 'Open (Due + Overdue)' : s}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="disputed" className="mb-1 block text-xs font-medium text-slate-600">Disputed</label>
          <select id="disputed" name="disputed" defaultValue={f.disputed} className={inputClass}>
            <option value="">Any</option>
            <option value="yes">Disputed</option>
            <option value="no">Not disputed</option>
          </select>
        </div>
        <div>
          <label htmlFor="from" className="mb-1 block text-xs font-medium text-slate-600">Invoice date from</label>
          <input id="from" name="from" type="date" defaultValue={f.from} className={inputClass} />
        </div>
        <div>
          <label htmlFor="to" className="mb-1 block text-xs font-medium text-slate-600">to</label>
          <input id="to" name="to" type="date" defaultValue={f.to} className={inputClass} />
        </div>
        {f.bucket && <input type="hidden" name="bucket" value={f.bucket} />}
        <button className={buttonClass('primary')}>Apply</button>
        {filtered && <Link href={href('/invoices', keep)} className={buttonClass('secondary')}>Clear</Link>}
      </form>
      {f.bucket && (
        <p className="mb-3 text-sm">
          Showing the <strong>{bucketLabel(f.bucket)}</strong> ageing bucket.{' '}
          <Link href={href('/invoices', keep, { ...params, bucket: '' })} className="text-blue-700 underline">Show all buckets</Link>
        </p>
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-2">
        <Table>
          <thead>
            <tr>
              {th('Number', 'number')}
              {th('Customer', 'customer')}
              {th('Date', 'date')}
              {th('Due', 'due')}
              {th('Total', 'total', true)}
              {th('Received', 'received', true)}
              {th('Credited', 'credited', true)}
              {th('Outstanding', 'outstanding', true)}
              {th('Status', 'status')}
              {th('Days late', 'late', true)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const cancelled = r.status === 'Cancelled';
              return (
                <tr key={r.invoice.id} className={r.status === 'Overdue' ? 'bg-red-50 text-red-900 hover:bg-red-100' : cancelled ? 'text-slate-400' : 'hover:bg-slate-50'}>
                  <td><Link href={href(`/invoices/${r.invoice.id}`, keep)} className="font-medium hover:underline">{r.invoice.invoiceNo}</Link></td>
                  <td><Link href={href(`/customers/${r.customer.id}`, keep)} className="hover:underline">{r.customer.name}</Link></td>
                  <td><DateText d={r.invoice.invoiceDate} /></td>
                  <td><DateText d={r.invoice.dueDate} /></td>
                  <td className={`num ${cancelled ? 'line-through' : ''}`}>{formatMoney(r.invoice.total)}</td>
                  <td className="num">{cancelled ? '—' : <Money p={r.received} blankZero />}</td>
                  <td className="num">{cancelled ? '—' : <Money p={r.credited} blankZero />}</td>
                  <td className="num font-medium">{cancelled ? '—' : <Money p={r.outstanding} />}</td>
                  <td><StatusBadges status={r.status} partPaid={r.isPartPaid} disputed={r.invoice.isDisputed} /></td>
                  <td className="num">{r.daysLate ?? ''}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={10}><Empty>No invoices match.</Empty></td></tr>}
          </tbody>
          <tfoot>
            <tr className="font-semibold [&_td]:border-t-2 [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-2">
              <td colSpan={4}>Total ({totals.count} invoice{totals.count === 1 ? '' : 's'}{rows.length !== totals.count ? ', cancelled excluded' : ''})</td>
              <td className="num">{formatMoney(totals.total)}</td>
              <td className="num">{formatMoney(totals.received)}</td>
              <td className="num">{formatMoney(totals.credited)}</td>
              <td className="num">{formatMoney(totals.outstanding)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </Table>
      </div>
    </div>
  );
}
