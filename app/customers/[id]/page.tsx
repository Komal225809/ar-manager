import Link from 'next/link';
import { notFound } from 'next/navigation';
import { setCustomerActive } from '@/lib/actions/customers';
import { addNote, setFollowUpDone } from '@/lib/actions/notes';
import { allocateCredit, deleteReceipt } from '@/lib/actions/receipts';
import {
  BUCKETS, customerPosition, invoiceRows, notesAsOf, promiseStatuses, receiptDeleteBlocker,
  receiptPositions, unappliedReceipts,
} from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { bucketLabel, formatBalance, formatDate, formatMoney, formatPct } from '@/lib/format';
import { pageContext } from '@/lib/page';
import { href } from '@/lib/url';
import { ActionButton } from '@/components/FormBits';
import { AllocateForm } from '@/components/forms/AllocateForm';
import { NoteForm } from '@/components/forms/NoteForm';
import {
  AsOfNotice, Badge, Balance, Card, DateText, Empty, LinkButton, Money, PageTitle, StatusBadges, Table,
} from '@/components/ui';

const PROMISE_TONE = { Kept: 'green', Broken: 'red', Pending: 'blue' } as const;

export default async function CustomerPage(props: PageProps<'/customers/[id]'>) {
  const [{ id }, ctx] = await Promise.all([props.params, pageContext(props.searchParams)]);
  const { asof, keep, today } = ctx;
  const data = await loadArData();
  const pos = customerPosition(data, Number(id), asof);
  if (!pos) notFound();
  const c = pos.customer;

  const invoices = invoiceRows(data, asof).filter((r) => r.customer.id === c.id).reverse();
  const receipts = receiptPositions(data, asof).filter((r) => r.receipt.customerId === c.id).reverse();
  const notes = notesAsOf(data, asof).filter((n) => n.customerId === c.id);
  const promises = new Map(promiseStatuses(data, asof).map((p) => [p.note.id, p]));
  const invById = new Map(data.invoices.map((i) => [i.id, i]));
  const canAllocate = unappliedReceipts(data, c.id).length > 0;
  const saved = ctx.get('saved');

  return (
    <div className="space-y-6">
      <PageTitle
        title={<>{c.code} · {c.name}</>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {c.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
            {pos.overLimit && <Badge tone="red">Over credit limit</Badge>}
            <span>Figures as at <strong>{formatDate(asof)}</strong></span>
          </span>
        }
        actions={
          <>
            {c.isActive && <LinkButton variant="primary" href={href('/invoices/new', keep, { customer: c.id })}>New invoice</LinkButton>}
            <LinkButton variant="primary" href={href('/receipts/new', keep, { customer: c.id })}>Record payment</LinkButton>
            <LinkButton href={href('/statement', keep, { customer: c.code })}>Statement</LinkButton>
            <LinkButton href={href(`/customers/${c.id}/edit`, keep)}>Edit</LinkButton>
            {c.isActive ? (
              <ActionButton action={setCustomerActive.bind(null, c.id, false)} label="Deactivate" variant="danger" confirm="Deactivate? It will not be able to receive new invoices." />
            ) : (
              <ActionButton action={setCustomerActive.bind(null, c.id, true)} label="Reactivate" />
            )}
          </>
        }
      />
      <AsOfNotice asof={asof} today={today} />
      {saved && (
        <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Receipt {saved} saved.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <Card title="Profile">
          <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
            <dt className="text-slate-500">Contact</dt><dd>{c.contactPerson}</dd>
            <dt className="text-slate-500">Email</dt><dd>{c.email}</dd>
            <dt className="text-slate-500">Phone</dt><dd>{c.phone ?? '—'}</dd>
            <dt className="text-slate-500">City, state</dt><dd>{c.city}, {c.state}</dd>
            <dt className="text-slate-500">GSTIN</dt><dd>{c.gstin ?? '—'}</dd>
            <dt className="text-slate-500">Credit terms</dt><dd>{c.creditDays} days</dd>
            <dt className="text-slate-500">Credit limit</dt><dd>{formatMoney(c.creditLimit)}</dd>
            <dt className="text-slate-500">TDS rate</dt><dd>{c.tdsRatePct}%</dd>
          </dl>
        </Card>

        <Card title="Balance">
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><div className="text-xs text-slate-500">Net balance</div><div className="text-lg font-semibold"><Balance p={pos.netBalance} /></div></div>
            <div><div className="text-xs text-slate-500">Invoices outstanding</div><div className="text-lg font-semibold">{formatMoney(pos.outstanding)}</div></div>
            <div><div className="text-xs text-slate-500">Unapplied credit</div><div className="text-lg font-semibold">{formatMoney(pos.unapplied)}</div></div>
            <div><div className="text-xs text-slate-500">Overdue</div><div className={`text-lg font-semibold ${pos.overdue > 0 ? 'text-red-700' : ''}`}>{formatMoney(pos.overdue)}</div></div>
          </div>
          <p className="mt-3 text-sm">
            <span className="text-slate-500">Ageing: </span>
            {BUCKETS.map((b, i) => (
              <span key={b} className={b !== 'Not due' && pos.buckets[b] > 0 ? 'text-red-700' : ''}>
                {i > 0 && ' · '}{bucketLabel(b)} {formatMoney(pos.buckets[b])}
              </span>
            ))}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            Credit limit used: <strong>{formatPct(pos.creditUsedPct)}</strong> of {formatMoney(c.creditLimit)}
          </p>
          {pos.overLimit && (
            <div className="mt-3 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
              Over credit limit: net balance {formatBalance(pos.netBalance)} is above the limit of {formatMoney(c.creditLimit)}.
            </div>
          )}
        </Card>
      </div>

      <Card title={`Invoices (${invoices.length})`} actions={<LinkButton href={href('/invoices', keep, { customer: c.id })}>Open in invoice list</LinkButton>}>
        <Table>
          <thead>
            <tr><th>Invoice</th><th>Date</th><th>Due</th><th>Description</th><th className="num">Total</th><th className="num">Outstanding</th><th className="num">Days late</th><th>Status</th></tr>
          </thead>
          <tbody>
            {invoices.map((r) => (
              <tr key={r.invoice.id} className={r.status === 'Overdue' ? 'bg-red-50 text-red-900' : r.status === 'Cancelled' ? 'text-slate-400' : ''}>
                <td><Link href={href(`/invoices/${r.invoice.id}`, keep)} className="font-medium hover:underline">{r.invoice.invoiceNo}</Link></td>
                <td><DateText d={r.invoice.invoiceDate} /></td>
                <td><DateText d={r.invoice.dueDate} /></td>
                <td className="max-w-xs truncate">{r.invoice.description}</td>
                <td className={`num ${r.status === 'Cancelled' ? 'line-through' : ''}`}>{formatMoney(r.invoice.total)}</td>
                <td className="num">{r.status === 'Cancelled' ? '—' : <Money p={r.outstanding} />}</td>
                <td className="num">{r.daysLate ?? ''}</td>
                <td><StatusBadges status={r.status} partPaid={r.isPartPaid} disputed={r.invoice.isDisputed} /></td>
              </tr>
            ))}
            {!invoices.length && <tr><td colSpan={8}><Empty>No invoices dated on or before {formatDate(asof)}.</Empty></td></tr>}
          </tbody>
        </Table>
      </Card>

      <Card title={`Receipts (${receipts.length})`}>
        <Table>
          <thead>
            <tr><th>Receipt</th><th>Date</th><th>Mode / reference</th><th className="num">Bank</th><th className="num">TDS</th><th className="num">Settlement</th><th className="num">Allocated</th><th className="num">Unapplied</th><th /></tr>
          </thead>
          <tbody>
            {receipts.map((r) => {
              const blocker = receiptDeleteBlocker(data, r.receipt.id);
              return (
                <tr key={r.receipt.id}>
                  <td className="font-medium">{r.receipt.receiptNo}</td>
                  <td><DateText d={r.receipt.receiptDate} /></td>
                  <td>{r.receipt.mode} · {r.receipt.reference}</td>
                  <td className="num">{formatMoney(r.receipt.bankAmount)}</td>
                  <td className="num"><Money p={r.receipt.tdsAmount} blankZero /></td>
                  <td className="num">{formatMoney(r.settlement)}</td>
                  <td className="num">{formatMoney(r.allocated)}</td>
                  <td className={`num ${r.unapplied > 0 ? 'font-semibold text-amber-800' : ''}`}><Money p={r.unapplied} blankZero /></td>
                  <td>
                    {!blocker && (
                      <ActionButton action={deleteReceipt.bind(null, r.receipt.id)} label="Delete" variant="danger" confirm={`Delete ${r.receipt.receiptNo}?`} />
                    )}
                  </td>
                </tr>
              );
            })}
            {!receipts.length && <tr><td colSpan={9}><Empty>No receipts dated on or before {formatDate(asof)}.</Empty></td></tr>}
          </tbody>
        </Table>
        <p className="mt-2 text-xs text-slate-500">
          Allocated and unapplied are as at {formatDate(asof)}. A receipt can be deleted only when nothing is allocated from it; remove allocations from the invoice page.
        </p>
      </Card>

      {canAllocate && (
        <Card title="Allocate unapplied credit">
          <AllocateForm action={allocateCredit} data={data} customerId={c.id} today={today} />
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`Notes (${notes.length})`}>
          {notes.length ? (
            <ol className="space-y-4">
              {notes.map((n) => {
                const inv = n.invoiceId ? invById.get(n.invoiceId) : undefined;
                const p = promises.get(n.id);
                const due = n.followUpDate !== null && !n.followUpDone && n.followUpDate <= asof;
                return (
                  <li key={n.id} className="border-l-2 border-slate-200 pl-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-800">{formatDate(n.noteDate)}</span>
                      <Badge>{n.noteType}</Badge>
                      {inv && <Link href={href(`/invoices/${inv.id}`, keep)} className="hover:underline">{inv.invoiceNo}</Link>}
                    </div>
                    <p className="mt-1 whitespace-pre-line">{n.body}</p>
                    {p && (
                      <p className="mt-1">
                        Promise: {formatMoney(p.promiseAmount)} by {formatDate(p.promiseDate)} ·{' '}
                        <Badge tone={PROMISE_TONE[p.status]}>{p.status}</Badge>{' '}
                        <span className="text-xs text-slate-500">received {formatMoney(p.received)} since the note</span>
                      </p>
                    )}
                    {n.followUpDate && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className={due ? 'font-medium text-red-700' : 'text-slate-600'}>
                          Follow up {formatDate(n.followUpDate)}{n.followUpDone ? ' · done' : due ? ' · due' : ''}
                        </span>
                        <ActionButton
                          action={setFollowUpDone.bind(null, n.id, !n.followUpDone)}
                          label={n.followUpDone ? 'Reopen' : 'Mark done'}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : <Empty>No notes yet.</Empty>}
        </Card>
        <Card title="Add a note">
          <NoteForm
            action={addNote}
            customerId={c.id}
            invoices={data.invoices.filter((i) => i.customerId === c.id && !i.isCancelled).map((i) => ({ id: i.id, invoiceNo: i.invoiceNo }))}
            today={today}
          />
        </Card>
      </div>
    </div>
  );
}
