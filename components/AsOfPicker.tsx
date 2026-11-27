'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The as-at date picker (R10). The chosen date lives in ?asof= so views can be bookmarked. */
export function AsOfPicker({ today }: { today: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = sp.get('asof');
  const current = fromUrl && ISO.test(fromUrl) ? fromUrl : today;
  const [draft, setDraft] = useState<{ base: string; value: string }>({ base: current, value: current });
  const value = draft.base === current ? draft.value : current;
  const [pending, startTransition] = useTransition();

  function go(d: string) {
    if (!ISO.test(d)) return;
    const p = new URLSearchParams(sp.toString());
    if (d === today) p.delete('asof');
    else p.set('asof', d);
    const qs = p.toString();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname));
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor="asof" className="font-medium text-slate-600">As at</label>
      <input
        id="asof"
        type="date"
        value={value}
        onChange={(e) => {
          setDraft({ base: current, value: e.target.value });
          go(e.target.value);
        }}
        className={`rounded border px-2 py-1 ${current !== today ? 'border-amber-500 bg-amber-50' : 'border-slate-300'}`}
      />
      {current !== today && (
        <button type="button" onClick={() => go(today)} className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-100">
          Today
        </button>
      )}
      {pending && <span className="text-xs text-slate-500">Loading…</span>}
    </div>
  );
}
