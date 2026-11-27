'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Overdue at a glance', match: (p: string) => p === '/' },
  { href: '/customers', label: 'Customers', match: (p: string) => p.startsWith('/customers') },
  { href: '/invoices', label: 'Invoices', match: (p: string) => p.startsWith('/invoices') },
  { href: '/receipts/new', label: 'Record payment', match: (p: string) => p.startsWith('/receipts') },
  { href: '/statement', label: 'Statement', match: (p: string) => p.startsWith('/statement') },
];

/** Navigation between the areas. Every link keeps the chosen ?asof=. */
export function NavLinks() {
  const pathname = usePathname();
  const asof = useSearchParams().get('asof');
  const suffix = asof ? `?asof=${encodeURIComponent(asof)}` : '';
  return (
    <nav className="flex flex-wrap gap-1 text-sm">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href + suffix}
          className={`rounded px-3 py-1.5 ${l.match(pathname) ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-200'}`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
