import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ListStatus } from '@/lib/ar/lists';
import type { Paise } from '@/lib/ar/types';
import { formatBalance, formatDate, formatMoney } from '@/lib/format';

/** Presentational pieces only. Nothing here calculates: amounts arrive from lib/ar. */

export function Money({ p, blankZero = false }: { p: Paise; blankZero?: boolean }) {
  if (blankZero && p === 0) return <span className="text-slate-400">—</span>;
  return <>{formatMoney(p)}</>;
}

export function Balance({ p }: { p: Paise }) {
  return <span className={p < 0 ? 'text-emerald-700' : undefined}>{formatBalance(p)}</span>;
}

export function DateText({ d }: { d: string | null | undefined }) {
  return <span className="whitespace-nowrap">{formatDate(d)}</span>;
}

const BADGE: Record<string, string> = {
  red: 'bg-red-100 text-red-800 border-red-200',
  amber: 'bg-amber-100 text-amber-900 border-amber-300',
  green: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  blue: 'bg-blue-100 text-blue-800 border-blue-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function Badge({ tone = 'slate', children }: { tone?: keyof typeof BADGE; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium ${BADGE[tone]}`}>
      {children}
    </span>
  );
}

const STATUS_TONE: Record<ListStatus, keyof typeof BADGE> = {
  Paid: 'green', Due: 'blue', Overdue: 'red', Cancelled: 'slate',
};

/** Status with the part-paid and disputed labels (R11). */
export function StatusBadges({ status, partPaid, disputed }: { status: ListStatus; partPaid?: boolean; disputed?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={STATUS_TONE[status]}>{status}</Badge>
      {partPaid && <Badge tone="slate">Part-paid</Badge>}
      {disputed && <Badge tone="amber">Disputed</Badge>}
    </span>
  );
}

export function PageTitle({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-slate-600">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, actions, className = '' }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
          {title && <h2 className="text-sm font-semibold text-slate-800">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'red' | 'green' }) {
  const color = tone === 'red' ? 'text-red-700' : tone === 'green' ? 'text-emerald-700' : 'text-slate-900';
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

const BUTTON = {
  primary: 'bg-slate-800 text-white hover:bg-slate-700 border-slate-800',
  secondary: 'bg-white text-slate-800 hover:bg-slate-100 border-slate-300',
  danger: 'bg-white text-red-700 hover:bg-red-50 border-red-300',
};
export type ButtonVariant = keyof typeof BUTTON;
export const buttonClass = (v: ButtonVariant = 'secondary') =>
  `inline-flex items-center gap-1 rounded border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON[v]}`;

export function LinkButton({ href, children, variant = 'secondary' }: { href: string; children: ReactNode; variant?: ButtonVariant }) {
  return <Link href={href} className={buttonClass(variant)}>{children}</Link>;
}

/** Scrollable table wrapper with consistent styling. */
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-2 [&_td]:py-1.5 [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-2 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-slate-500">
        {children}
      </table>
    </div>
  );
}

/** A sortable column header: a link that sets ?sort= and flips ?dir=. */
export function SortTh({ label, sortKey, current, dir, makeHref, num = false }: {
  label: string; sortKey: string; current: string; dir: 'asc' | 'desc';
  makeHref: (sort: string, dir: 'asc' | 'desc') => string; num?: boolean;
}) {
  const active = current === sortKey;
  const nextDir = active && dir === 'asc' ? 'desc' : 'asc';
  return (
    <th className={num ? 'num' : undefined}>
      <Link href={makeHref(sortKey, nextDir)} className="hover:text-slate-900">
        {label}
        {active ? (dir === 'asc' ? ' ▲' : ' ▼') : ''}
      </Link>
    </th>
  );
}

/** Shown when the user is looking at a date other than today. */
export function AsOfNotice({ asof, today }: { asof: string; today: string }) {
  if (asof === today) return null;
  return (
    <div className="mb-4 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 print:hidden">
      Showing figures as at <strong>{formatDate(asof)}</strong>. Records dated after this are hidden.
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 text-sm text-slate-500">{children}</p>;
}
