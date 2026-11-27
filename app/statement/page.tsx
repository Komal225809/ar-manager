import { BUCKETS, statement } from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { bucketLabel, formatBalance, formatDate, formatMoney } from '@/lib/format';
import { pageContext } from '@/lib/page';
import { SELLER } from '@/lib/seller';
import { statementParams } from '@/lib/statement-params';
import { href } from '@/lib/url';
import { inputClass, PrintButton } from '@/components/FormBits';
import { buttonClass, LinkButton, PageTitle } from '@/components/ui';

/** R15: statement of account. The same page is the A4 print layout. */
export default async function StatementPage(props: PageProps<'/statement'>) {
  const ctx = await pageContext(props.searchParams);
  const data = await loadArData();
  const { customer, from, to, error } = statementParams(data, ctx.get, ctx.asof);
  const s = customer && !error ? statement(data, customer.id, from, to) : null;

  return (
    <div>
      <div className="print:hidden">
        <PageTitle
          title="Statement of account"
          actions={s && customer && (
            <>
              <PrintButton />
              <LinkButton href={href('/statement/export', null, { customer: customer.code, from, to })}>Download CSV</LinkButton>
            </>
          )}
        />
        <form action="/statement" className="mb-6 flex flex-wrap items-end gap-2">
          {ctx.keep && <input type="hidden" name="asof" value={ctx.keep} />}
          <div className="w-72">
            <label htmlFor="customer" className="mb-1 block text-xs font-medium text-slate-600">Customer</label>
            <select id="customer" name="customer" defaultValue={customer?.code ?? ''} className={inputClass}>
              <option value="">Choose…</option>
              {data.customers.map((c) => <option key={c.id} value={c.code}>{c.code} · {c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="from" className="mb-1 block text-xs font-medium text-slate-600">From</label>
            <input id="from" name="from" type="date" defaultValue={from} className={inputClass} />
          </div>
          <div>
            <label htmlFor="to" className="mb-1 block text-xs font-medium text-slate-600">To</label>
            <input id="to" name="to" type="date" defaultValue={to} className={inputClass} />
          </div>
          <button className={buttonClass('primary')}>Show statement</button>
        </form>
        {error && <div className="mb-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div>}
        {!customer && !error && <p className="text-sm text-slate-500">Choose a customer and a period.</p>}
      </div>

      {s && customer && (
        <article className="rounded-lg border border-slate-200 bg-white p-6 print:rounded-none print:border-0 print:p-0">
          <header className="mb-6 flex flex-wrap justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-lg font-semibold">{SELLER.name}</div>
              <div className="text-sm text-slate-600">{SELLER.address}, {SELLER.state}</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-semibold">Statement of account</div>
              <div className="text-sm text-slate-600">{formatDate(from)} to {formatDate(to)}</div>
            </div>
          </header>
          <section className="mb-4 text-sm">
            <div className="font-semibold">{customer.name} ({customer.code})</div>
            <div className="text-slate-600">{customer.contactPerson} · {customer.email}</div>
            <div className="text-slate-600">{customer.city}, {customer.state}{customer.gstin ? ` · GSTIN ${customer.gstin}` : ''}</div>
          </section>

          <table className="w-full border-collapse text-sm [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-2 [&_td]:py-1.5 [&_th]:border-b-2 [&_th]:border-slate-300 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_th]:uppercase [&_th]:text-slate-600">
            <thead>
              <tr><th>Date</th><th>Document</th><th>Particulars</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr>
            </thead>
            <tbody>
              <tr className="font-medium">
                <td>{formatDate(from)}</td><td /><td>Opening balance</td><td /><td />
                <td className="num">{formatBalance(s.opening)}</td>
              </tr>
              {s.lines.map((l, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap">{formatDate(l.date)}</td>
                  <td className="whitespace-nowrap">{l.docNo}</td>
                  <td>{l.kind === 'Invoice' ? `Invoice: ${l.description}` : l.description}</td>
                  <td className="num">{l.debit ? formatMoney(l.debit) : ''}</td>
                  <td className="num">{l.credit ? formatMoney(l.credit) : ''}</td>
                  <td className="num">{formatBalance(l.balance)}</td>
                </tr>
              ))}
              {!s.lines.length && <tr><td colSpan={6} className="text-slate-500">No transactions in this period.</td></tr>}
            </tbody>
            <tfoot>
              <tr className="font-semibold [&_td]:border-t-2 [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1.5">
                <td>{formatDate(to)}</td><td /><td>Closing balance</td>
                <td className="num">{formatMoney(s.totalDebit)}</td>
                <td className="num">{formatMoney(s.totalCredit)}</td>
                <td className="num">{formatBalance(s.closing)}</td>
              </tr>
            </tfoot>
          </table>

          <section className="mt-6 break-inside-avoid">
            <h2 className="mb-2 text-sm font-semibold">Closing balance by age (as at {formatDate(to)})</h2>
            <table className="w-full border-collapse text-sm [&_td]:border [&_td]:border-slate-200 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1 [&_th]:text-xs">
              <thead>
                <tr>
                  {BUCKETS.map((b) => <th key={b} className="num">{bucketLabel(b)}{b === 'Not due' ? '' : ' days'}</th>)}
                  <th className="num">Unapplied credit</th>
                  <th className="num">Closing balance</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  {BUCKETS.map((b) => <td key={b} className="num">{formatMoney(s.ageing[b])}</td>)}
                  <td className="num">{s.unapplied ? `− ${formatMoney(s.unapplied)}` : formatMoney(0)}</td>
                  <td className="num font-semibold">{formatBalance(s.closing)}</td>
                </tr>
              </tbody>
            </table>
            {s.unapplied > 0 && (
              <p className="mt-2 text-sm">
                We hold {formatMoney(s.unapplied)} received from you that is not yet set against an invoice.
              </p>
            )}
            <p className="mt-4 text-xs text-slate-500">
              Dr: amount due to {SELLER.name}. Cr: amount in your favour. TDS deducted by you is credited separately.
            </p>
          </section>
        </article>
      )}
    </div>
  );
}
