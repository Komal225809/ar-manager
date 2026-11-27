import Link from 'next/link';
import { CUSTOMER_SORTS, customerRows, sortRows, type SortDir } from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { formatDate, formatMoney, formatPct } from '@/lib/format';
import { pageContext } from '@/lib/page';
import { href } from '@/lib/url';
import { inputClass } from '@/components/FormBits';
import { AsOfNotice, Badge, Balance, buttonClass, Empty, LinkButton, PageTitle, SortTh, Table } from '@/components/ui';

export default async function CustomersPage(props: PageProps<'/customers'>) {
  const ctx = await pageContext(props.searchParams);
  const { asof, keep, today } = ctx;
  const q = ctx.get('q');
  const status = (['active', 'inactive'].includes(ctx.get('status')) ? ctx.get('status') : '') as '' | 'active' | 'inactive';
  const sort = ctx.get('sort') in CUSTOMER_SORTS ? ctx.get('sort') : 'code';
  const dir: SortDir = ctx.get('dir') === 'desc' ? 'desc' : 'asc';

  const data = await loadArData();
  const rows = sortRows(customerRows(data, asof, { q, status }), CUSTOMER_SORTS[sort], dir);
  const sortHref = (s: string, d: SortDir) => href('/customers', keep, { q, status, sort: s, dir: d });

  return (
    <div>
      <PageTitle
        title="Customers"
        subtitle={<>Balances as at <strong>{formatDate(asof)}</strong></>}
        actions={<LinkButton variant="primary" href={href('/customers/new', keep)}>New customer</LinkButton>}
      />
      <AsOfNotice asof={asof} today={today} />

      <form className="mb-4 flex flex-wrap items-end gap-2" action="/customers">
        {keep && <input type="hidden" name="asof" value={keep} />}
        <input type="hidden" name="sort" value={sort} />
        <input type="hidden" name="dir" value={dir} />
        <div className="w-72">
          <label htmlFor="q" className="mb-1 block text-xs font-medium text-slate-600">Search code, name, contact or email</label>
          <input id="q" name="q" defaultValue={q} className={inputClass} />
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block text-xs font-medium text-slate-600">Status</label>
          <select id="status" name="status" defaultValue={status} className={inputClass}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <button className={buttonClass('primary')}>Apply</button>
        {(q || status) && <Link href={href('/customers', keep)} className={buttonClass('secondary')}>Clear</Link>}
      </form>

      <div className="rounded-lg border border-slate-200 bg-white p-2">
        <Table>
          <thead>
            <tr>
              <SortTh label="Code" sortKey="code" current={sort} dir={dir} makeHref={sortHref} />
              <SortTh label="Name" sortKey="name" current={sort} dir={dir} makeHref={sortHref} />
              <SortTh label="City, state" sortKey="location" current={sort} dir={dir} makeHref={sortHref} />
              <SortTh label="Contact" sortKey="contact" current={sort} dir={dir} makeHref={sortHref} />
              <SortTh label="Credit days" sortKey="creditDays" current={sort} dir={dir} makeHref={sortHref} num />
              <SortTh label="Credit limit" sortKey="creditLimit" current={sort} dir={dir} makeHref={sortHref} num />
              <SortTh label="Balance" sortKey="balance" current={sort} dir={dir} makeHref={sortHref} num />
              <SortTh label="Overdue" sortKey="overdue" current={sort} dir={dir} makeHref={sortHref} num />
              <SortTh label="Limit used" sortKey="used" current={sort} dir={dir} makeHref={sortHref} num />
              <SortTh label="Status" sortKey="status" current={sort} dir={dir} makeHref={sortHref} />
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const c = p.customer;
              return (
                <tr key={c.id} className={`hover:bg-slate-50 ${c.isActive ? '' : 'text-slate-500'}`}>
                  <td><Link href={href(`/customers/${c.id}`, keep)} className="font-medium hover:underline">{c.code}</Link></td>
                  <td><Link href={href(`/customers/${c.id}`, keep)} className="hover:underline">{c.name}</Link></td>
                  <td>{c.city}, {c.state}</td>
                  <td>{c.contactPerson}<div className="text-xs text-slate-500">{c.email}</div></td>
                  <td className="num">{c.creditDays}</td>
                  <td className="num">{formatMoney(c.creditLimit)}</td>
                  <td className="num"><Balance p={p.netBalance} /></td>
                  <td className={`num ${p.overdue > 0 ? 'font-medium text-red-700' : ''}`}>{p.overdue ? formatMoney(p.overdue) : <span className="text-slate-300">—</span>}</td>
                  <td className={`num ${p.overLimit ? 'font-semibold text-red-700' : ''}`}>{formatPct(p.creditUsedPct)}</td>
                  <td className="space-x-1 whitespace-nowrap">
                    {c.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
                    {p.overLimit && <Badge tone="red">Over limit</Badge>}
                  </td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={10}><Empty>No customers match.</Empty></td></tr>}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
