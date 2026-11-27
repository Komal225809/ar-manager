import 'server-only';
import { revalidatePath } from 'next/cache';
import { isValidIsoDate } from '@/lib/ar/dates';

/** Every save can change figures on every screen, so refresh the whole app. */
export function refreshAll() {
  revalidatePath('/', 'layout');
}

/** The as-at date the form was submitted from, to keep it in the redirect. */
export function keptAsOf(fd: FormData): string | null {
  const v = fd.get('asof');
  return typeof v === 'string' && isValidIsoDate(v) ? v : null;
}

/** Allocation lines posted as alloc_<invoiceId> = rupees. Blank and zero lines are skipped. */
export function allocationFields(fd: FormData): { invoiceId: number; raw: string }[] {
  const out: { invoiceId: number; raw: string }[] = [];
  for (const [k, v] of fd.entries()) {
    const m = /^alloc_(\d+)$/.exec(k);
    if (!m || typeof v !== 'string' || v.trim() === '') continue;
    out.push({ invoiceId: Number(m[1]), raw: v.trim() });
  }
  return out;
}
