import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cancelInvoice, createCreditNote, setDisputed } from '@/lib/actions/invoices';
import { addNote, setFollowUpDone } from '@/lib/actions/notes';
import { removeAllocation } from '@/lib/actions/receipts';
import { cancellationBlocker, invoicePositions, invoiceRemaining, notesAsOf, promiseStatuses } from '@/lib/ar';
import { loadArData } from '@/lib/ar/load';
import { bucketLabel, formatDate, formatMoney } from '@/lib/format';
import { pageContext } from '@/lib/page';
import { href } from '@/lib/url';
import { ActionButton } from '@/components/FormBits';
import { CreditNoteForm } from '@/components/forms/CreditNoteForm';
import { NoteForm } from '@/components/forms/NoteForm';
import { AsOfNotice, Badge, Card, DateText, Empty, LinkButton, PageTitle, StatusBadges, Table } from '@/components/ui';

export default async function InvoicePage(props: PageProps<'/invoices/[id]'>) {
  const [{ id }, ctx] = await Promise.all([props.params, pageContext(props.searchParams)]);
  const { asof, keep, today } = ctx;
  const data = await loadArData();
  const inv = data.invoices.find((i) => i.id === Number(id));
  if (!inv) notFound();
  const cust = data.customers.find((c) => c.id === inv.customerId)!;

  const pos = invoicePositions(data, asof).find((p) => p.invoice.id === inv.id) ?? null;
  const notYet = inv.invoiceDate > asof;
  const allocations = data.allocations.filter((a) => a.invoiceId === inv.id);
  const receiptById = new Map(data.receipts.map((r) => [r.id, r]));
  const creditNotes = data.creditNotes.filter((c) => c.invoiceId === inv.id);
  const notes = notesAsOf(data, asof).filter((n) => n.invoiceId === inv.id);
  const promises = new Map(promiseStatuses(data, asof).map((p) => [p.note.id, p]));
  const remaining = invoiceRemaining(data, inv.id);
  const blocker = cancellationBlocker(data, inv.id);
  const half = inv.gstRatePct / 2;

  return (
    <div className="space-y-6">
      <PageTitle
        title={inv.invoiceNo}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Link href={href(`/customers/${cust.id}`, keep)} className="font-medium hover:underline">{cust.code} · {cust.name}</Link>
            {inv.isCancelled ? <StatusBadges status="Cancelled" disputed={inv.isDisputed} />
              : pos ? <StatusBadges status={pos.status} partPaid={pos.isPartPaid} disputed={inv.isDisputed} />
              : <Badge>Dated after {formatDate(asof)}</Badge>}
          </span>
        }
        actions={
          <>
            {!inv.isCancelled && (
              <ActionButton
                action={setDisputed.bind(null, inv.id, !inv.isDisputed)}
                label={inv.isDisputed ? 'Clear dispute' : 'Mark disputed'}
                variant={inv.isDisputed ? 'secondary' : 'secondary'}
              />
            )}
            {!inv.isCancelled && (
              <ActionButton
                action={cancelInvoice.bind(null, inv.id)}
                label="Cancel invoice"
                variant="danger"
                confirm="Cancel this invoice? Its number stays used and it cannot be reinstated."
                disabledReason={blocker}
              />
            )}
            <LinkButton href={href('/statement', keep, { customer: cust.code })}>Statement</LinkButton>
          </>
        }
      />
      <AsOfNotice asof={asof} today={today} />
      {inv.isCancelled && (
        <div className="rounded border border-slate-300 bg-slate-100 px-3 py-2 text-sm">
          This invoice is cancelled. It keeps its number and is left out of every total, balance, ageing figure, statement and DSO.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Invoice">
          <dl className="grid grid-cols-[9rem_1fr] gap-y-1 text-sm">
            <dt className="text-slate-500">Invoice date</dt><dd>{formatDate(inv.invoiceDate)}</dd>
            <dt className="text-slate-500">Due date</dt><dd>{formatDate(inv.dueDate)}</dd>
            <dt className="text-slate-500">Description</dt><dd>{inv.description}</dd>
            <dt className="text-slate-500">Place of supply</dt><dd>{cust.state}</dd>
          </dl>
          <table className="mt-4 w-full text-sm [&_td]:py-1">
            <tbody>
              <tr><td>Taxable value</td><td className="num">{formatMoney(inv.taxableValue)}</td></tr>
              {inv.cgst > 0 || inv.sgst > 0 ? (
                <>
                  <tr><td>CGST @ {half}%</td><td className="num">{formatMoney(inv.cgst)}</td></tr>
                  <tr><td>SGST @ {half}%</td><td className="num">{formatMoney(inv.sgst)}</td></tr>
                </>
              ) : (
                <tr><td>{inv.igst > 0 ? 'IGST' : 'GST'} @ {inv.gstRatePct}%</td><td className="num">{formatMoney(inv.igst)}</td></tr>
              )}
              <tr className="border-t border-slate-300 font-semibold"><td>Total</td><td className="num">{formatMoney(inv.total)}</td></tr>
            </tbody>
          </table>
        </Card>

        <Card title={`Position as at ${formatDate(asof)}`}>
          {inv.isCancelled ? <Empty>Cancelled: no position.</Empty> : notYet || !pos ? (
            <Empty>This invoice is dated {formatDate(inv.invoiceDate)}, after the as-at date, so it does not exist yet.</Empty>
          ) : (
            <table className="w-full text-sm [&_td]:py-1">
              <tbody>
                <tr><td>Total</td><td className="num">{formatMoney(inv.total)}</td></tr>
                <tr><td>Received (allocations dated on or before)</td><td className="num">− {formatMoney(pos.received)}</td></tr>
                <tr><td>Credited (credit notes dated on or before)</td><td className="num">− {formatMoney(pos.credited)}</td></tr>
                <tr className="border-t border-slate-300 font-semibold"><td>Outstanding</td><td className="num">{formatMoney(pos.outstanding)}</td></tr>
                <tr><td>Days past due</td><td className={`num ${pos.status === 'Overdue' ? 'font-semibold text-red-700' : ''}`}>{pos.daysPastDue}</td></tr>
                <tr><td>Ageing bucket</td><td className="num">{pos.bucket ? bucketLabel(pos.bucket) : "— (nothing outstanding)"}</td></tr>
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card title={`Allocations (${allocations.length})`}>
        <Table>
          <thead><tr><th>Receipt</th><th>Receipt date</th><th>Allocation date</th><th className="num">Amount</th><th /></tr></thead>
          <tbody>
            {allocations.map((a) => {
              const r = receiptById.get(a.receiptId)!;
              const later = a.allocationDate > asof;
              return (
                <tr key={a.id} className={later ? 'text-slate-400' : ''}>
                  <td className="font-medium">{r.receiptNo} <span className="text-xs text-slate-500">({r.mode} · {r.reference})</span></td>
                  <td><DateText d={r.receiptDate} /></td>
                  <td><DateText d={a.allocationDate} />{later && <span className="ml-1 text-xs">(after as-at date)</span>}</td>
                  <td className="num">{formatMoney(a.amount)}</td>
                  <td className="text-right">
                    <ActionButton action={removeAllocation.bind(null, a.id)} label="Remove" variant="danger" confirm="Remove this allocation? The amount goes back to unapplied credit." />
                  </td>
                </tr>
              );
            })}
            {!allocations.length && <tr><td colSpan={5}><Empty>Nothing allocated.</Empty></td></tr>}
          </tbody>
        </Table>
      </Card>

      <Card title={`Credit notes (${creditNotes.length})`}>
        <Table>
          <thead><tr><th>Credit note</th><th>Date</th><th>Reason</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">Total</th></tr></thead>
          <tbody>
            {creditNotes.map((c) => (
              <tr key={c.id} className={c.creditNoteDate > asof ? 'text-slate-400' : ''}>
                <td className="font-medium">{c.creditNoteNo}</td>
                <td><DateText d={c.creditNoteDate} /></td>
                <td>{c.reason}</td>
                <td className="num">{formatMoney(c.taxableValue)}</td>
                <td className="num">{c.igst > 0 ? `IGST ${formatMoney(c.igst)}` : `CGST ${formatMoney(c.cgst)} + SGST ${formatMoney(c.sgst)}`}</td>
                <td className="num">{formatMoney(c.total)}</td>
              </tr>
            ))}
            {!creditNotes.length && <tr><td colSpan={6}><Empty>No credit notes.</Empty></td></tr>}
          </tbody>
        </Table>
        {!inv.isCancelled && remaining > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <h3 className="mb-2 text-sm font-semibold">Raise a credit note</h3>
            <CreditNoteForm
              action={createCreditNote.bind(null, inv.id)}
              invoice={inv}
              customerState={cust.state}
              remaining={remaining}
              numbers={{ invoices: [], receipts: [], creditNotes: data.creditNotes }}
              today={today}
            />
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`Notes on this invoice (${notes.length})`}>
          {notes.length ? (
            <ol className="space-y-3">
              {notes.map((n) => {
                const p = promises.get(n.id);
                return (
                  <li key={n.id} className="border-l-2 border-slate-200 pl-3 text-sm">
                    <div className="text-xs text-slate-500"><span className="font-medium text-slate-800">{formatDate(n.noteDate)}</span> · {n.noteType}</div>
                    <p className="mt-1 whitespace-pre-line">{n.body}</p>
                    {p && <p className="mt-1">Promise: {formatMoney(p.promiseAmount)} by {formatDate(p.promiseDate)} · <Badge tone={p.status === 'Kept' ? 'green' : p.status === 'Broken' ? 'red' : 'blue'}>{p.status}</Badge></p>}
                    {n.followUpDate && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span>Follow up {formatDate(n.followUpDate)}{n.followUpDone ? ' · done' : ''}</span>
                        <ActionButton action={setFollowUpDone.bind(null, n.id, !n.followUpDone)} label={n.followUpDone ? 'Reopen' : 'Mark done'} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : <Empty>No notes on this invoice.</Empty>}
        </Card>
        <Card title="Add a note">
          <NoteForm action={addNote} customerId={cust.id} invoices={[]} fixedInvoiceId={inv.id} today={today} />
        </Card>
      </div>
    </div>
  );
}
