import Link from 'next/link';
import {
  BUCKETS, balanceCheck, customerPositions, followUpsDue, invoiceRows, promiseStatuses,
  receiptPositions, sortRows, sumCustomerPositions, summary,
} from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { bucketLabel, formatBalance, formatDate, formatMoney, formatPct } from '@/lib/format';
import { pageContext } from '@/lib/page';
import { href } from '@/lib/url';
import { AsOfNotice, Badge, Balance, Card, DateText, Empty, LinkButton, Money, PageTitle, Stat, Table } from '@/components/ui';

/** Overdue at a glance: the home screen. Every figure comes from lib/ar as at ?asof=. */
export default async function Home(props: PageProps<'/'>) {
  const { asof, keep, today } = await pageContext(props.searchParams);
  const data = await loadArData();

  const s = summary(data, asof);
  const all = customerPositions(data, asof);
  const ageing = all.filter((p) => p.outstanding !== 0 || p.unapplied !== 0);
  const totals = sumCustomerPositions(all);
  const overdue = sortRows(invoiceRows(data, asof).filter((r) => r.status === 'Overdue'), (r) => r.daysLate, 'desc');
  const overLimit = all.filter((p) => p.overLimit);
  const broken = promiseStatuses(data, asof).filter((p) => p.status === 'Broken');
  const followUps = followUpsDue(data, asof);
  const unapplied = receiptPositions(data, asof).filter((r) => r.unapplied > 0);
  const differences = balanceCheck(data, asof);
  const custById = new Map(data.customers.map((c) => [c.id, c]));
  const invById = new Map(data.invoices.map((i) => [i.id, i]));
  const custHref = (id: number) => href(`/customers/${id}`, keep);

  return (
    <div>
      <PageTitle
        title="Overdue at a glance"
        subtitle={<>All figures as at <strong>{formatDate(asof)}</strong></>}
        actions={<LinkButton href={href('/ageing/export', null, { asof })}>Export ageing CSV</LinkButton>}
      />
      <AsOfNotice asof={asof} today={today} />

      {differences.length > 0 && (
        <div className="mb-4 rounded border border-red-400 bg-red-50 p-3 text-sm text-red-800">
          <strong>Control check failed (R14)</strong> for {differences.map((d) => d.code).join(', ')}. Figures may be wrong.
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total outstanding" value={formatMoney(s.outstanding)} sub="on invoices" />
        <Stat label="Unapplied credit" value={formatMoney(s.unapplied)} sub="received, not yet allocated" />
        <Stat label="Net receivable" value={formatBalance(s.netReceivable)} sub="outstanding − unapplied" />
        <Stat label="Overdue" value={formatMoney(s.overdue)} sub={`${formatPct(s.overduePct, 1)} of outstanding`} tone={s.overdue > 0 ? 'red' : undefined} />
        <Stat label="DSO" value={s.dso === null ? '—' : `${s.dso} days`} sub="last 90 days of sales" />
        <Stat label="Overdue invoices" value={s.overdueInvoices} tone={s.overdueInvoices > 0 ? 'red' : undefined} />
      </div>

      <Card title="Ageing by customer" className="mb-6">
        <Table>
          <thead>
            <tr>
              <th>Customer</th>
              {BUCKETS.map((b) => <th key={b} className="num">{bucketLabel(b)}</th>)}
              <th className="num">Outstanding</th>
              <th className="num">Unapplied</th>
              <th className="num">Net balance</th>
            </tr>
          </thead>
          <tbody>
            {ageing.map((p) => (
              <tr key={p.customer.id} className="hover:bg-slate-50">
                <td>
                  <Link href={custHref(p.customer.id)} className="font-medium hover:underline">{p.customer.code}</Link>{' '}
                  <span className="text-slate-600">{p.customer.name}</span>
                  {p.overLimit && <span className="ml-1"><Badge tone="red">Over limit</Badge></span>}
                </td>
                {BUCKETS.map((b) => (
                  <td key={b} className={`num ${b !== 'Not due' && p.buckets[b] > 0 ? 'text-red-700' : ''}`}>
                    {p.buckets[b] ? (
                      <Link className="hover:underline" href={href('/invoices', keep, { customer: p.customer.id, bucket: b })}>{formatMoney(p.buckets[b])}</Link>
                    ) : <span className="text-slate-300">—</span>}
                  </td>
                ))}
                <td className="num">
                  <Link className="hover:underline" href={href('/invoices', keep, { customer: p.customer.id, status: 'Open' })}><Money p={p.outstanding} /></Link>
                </td>
                <td className="num"><Money p={p.unapplied} blankZero /></td>
                <td className="num font-medium"><Balance p={p.netBalance} /></td>
              </tr>
            ))}
            {!ageing.length && <tr><td colSpan={10}><Empty>Nothing outstanding.</Empty></td></tr>}
          </tbody>
          <tfoot>
            <tr className="font-semibold [&_td]:border-t-2 [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-2">
              <td>Total</td>
              {BUCKETS.map((b) => <td key={b} className="num">{formatMoney(totals.buckets[b])}</td>)}
              <td className="num">{formatMoney(totals.outstanding)}</td>
              <td className="num">{formatMoney(totals.unapplied)}</td>
              <td className="num">{formatBalance(totals.netBalance)}</td>
            </tr>
          </tfoot>
        </Table>
        <p className="mt-2 text-xs text-slate-500">Unapplied credit is shown separately and is not netted off against any bucket.</p>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <Card title={`Overdue invoices (${overdue.length})`}>
          <Table>
            <thead>
              <tr><th>Invoice</th><th>Customer</th><th>Due</th><th className="num">Days late</th><th className="num">Outstanding</th><th /></tr>
            </thead>
            <tbody>
              {overdue.map((r) => (
                <tr key={r.invoice.id} className="bg-red-50 text-red-900 hover:bg-red-100">
                  <td><Link href={href(`/invoices/${r.invoice.id}`, keep)} className="font-medium hover:underline">{r.invoice.invoiceNo}</Link></td>
                  <td><Link href={custHref(r.customer.id)} className="hover:underline">{r.customer.name}</Link></td>
                  <td><DateText d={r.invoice.dueDate} /></td>
                  <td className="num">{r.daysLate}</td>
                  <td className="num">{formatMoney(r.outstanding)}</td>
                  <td className="space-x-1 whitespace-nowrap">
                    {r.isPartPaid && <Badge>Part-paid</Badge>}
                    {r.invoice.isDisputed && <Badge tone="amber">Disputed</Badge>}
                  </td>
                </tr>
              ))}
              {!overdue.length && <tr><td colSpan={6}><Empty>No overdue invoices.</Empty></td></tr>}
            </tbody>
          </Table>
        </Card>

        <Card title="Needs attention">
          <div className="space-y-5 text-sm">
            <section>
              <h3 className="mb-1 font-semibold">Over credit limit ({overLimit.length})</h3>
              {overLimit.length ? (
                <ul className="space-y-1">
                  {overLimit.map((p) => (
                    <li key={p.customer.id}>
                      <Link href={custHref(p.customer.id)} className="font-medium hover:underline">{p.customer.name}</Link>:{' '}
                      {formatBalance(p.netBalance)} against a limit of {formatMoney(p.customer.creditLimit)}
                    </li>
                  ))}
                </ul>
              ) : <Empty>None.</Empty>}
            </section>
            <section>
              <h3 className="mb-1 font-semibold">Broken promises ({broken.length})</h3>
              {broken.length ? (
                <ul className="space-y-1">
                  {broken.map((p) => {
                    const c = custById.get(p.note.customerId)!;
                    return (
                      <li key={p.note.id}>
                        <Link href={custHref(c.id)} className="font-medium hover:underline">{c.name}</Link>: promised{' '}
                        {formatMoney(p.promiseAmount)} by {formatDate(p.promiseDate)}; received {formatMoney(p.received)}
                        <span className="text-slate-500"> (noted {formatDate(p.note.noteDate)})</span>
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty>None.</Empty>}
            </section>
            <section>
              <h3 className="mb-1 font-semibold">Follow-ups due ({followUps.length})</h3>
              {followUps.length ? (
                <ul className="space-y-1">
                  {followUps.map((n) => {
                    const c = custById.get(n.customerId)!;
                    const inv = n.invoiceId ? invById.get(n.invoiceId) : undefined;
                    return (
                      <li key={n.id}>
                        <span className="whitespace-nowrap font-medium">{formatDate(n.followUpDate)}</span> ·{' '}
                        <Link href={custHref(c.id)} className="hover:underline">{c.name}</Link>
                        {inv && <> · <Link href={href(`/invoices/${inv.id}`, keep)} className="hover:underline">{inv.invoiceNo}</Link></>}
                        <div className="text-slate-600">{n.body}</div>
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty>None.</Empty>}
            </section>
            <section>
              <h3 className="mb-1 font-semibold">Unapplied credit to allocate ({unapplied.length})</h3>
              {unapplied.length ? (
                <ul className="space-y-1">
                  {unapplied.map((r) => {
                    const c = custById.get(r.receipt.customerId)!;
                    return (
                      <li key={r.receipt.id}>
                        <Link href={custHref(c.id)} className="font-medium hover:underline">{c.name}</Link>:{' '}
                        {formatMoney(r.unapplied)} from {r.receipt.receiptNo} ({formatDate(r.receipt.receiptDate)})
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty>None.</Empty>}
            </section>
          </div>
        </Card>
      </div>
    </div>
  );
}
