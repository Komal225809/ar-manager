'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { loadArData } from '@/lib/ar/load';
import { db } from '@/lib/db';
import { friendlyDbError } from '@/lib/db-errors';
import { toRupees } from '@/lib/format';
import { INDIAN_STATES } from '@/lib/states';
import { href } from '@/lib/url';
import { formObject, issues, zAmount } from '@/lib/validation';
import { fail, type ActionState } from './state';
import { keptAsOf, refreshAll } from './common';

const required = (label: string, max = 200) =>
  z.string().trim().min(1, { error: `Enter the ${label}.` }).max(max, { error: `The ${label} is too long.` });
const optional = (max: number) =>
  z.string().trim().max(max).optional().transform((s) => (s ? s : null));

const CustomerSchema = z.object({
  code: required('customer code', 20).regex(/^[A-Za-z0-9_-]+$/, { error: 'The code can use letters, digits, - and _ only.' }),
  name: required('customer name'),
  city: required('city', 100),
  state: z.string().trim().refine((s) => (INDIAN_STATES as readonly string[]).includes(s), { error: 'Choose a state.' }),
  contact_person: required('contact person', 120),
  email: z.string().trim().pipe(z.email({ error: 'Enter a valid email address.' })),
  phone: optional(30),
  gstin: optional(15)
    .transform((s) => (s ? s.toUpperCase() : null))
    .refine((s) => s === null || /^[0-9A-Z]{15}$/.test(s), { error: 'A GSTIN has exactly 15 letters and digits.' }),
  credit_days: z.string().trim().regex(/^\d{1,4}$/, { error: 'Credit days must be a whole number, 0 or more.' }).transform(Number),
  credit_limit: zAmount('The credit limit'),
  tds_rate_pct: z.string().trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, { error: 'The TDS rate must be a number from 0 to 100.' })
    .transform(Number)
    .refine((n) => n >= 0 && n <= 100, { error: 'The TDS rate must be from 0 to 100.' }),
});

/** Add (id = null) or edit a customer. */
export async function saveCustomer(id: number | null, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = CustomerSchema.safeParse(values);
  if (!parsed.success) return { ok: false, ...issues(parsed.error), values };
  const c = parsed.data;

  const data = await loadArData();
  if (id !== null && !data.customers.some((x) => x.id === id)) return fail('This customer no longer exists.', { values });
  const clash = data.customers.find((x) => x.code.toLowerCase() === c.code.toLowerCase() && x.id !== id);
  if (clash) {
    return fail(`Code ${c.code} is already used by ${clash.name}.`, { values, fieldErrors: { code: 'This code is already used.' } });
  }

  const row = {
    code: c.code, name: c.name, city: c.city, state: c.state, contact_person: c.contact_person,
    email: c.email, phone: c.phone, gstin: c.gstin, credit_days: c.credit_days,
    credit_limit: toRupees(c.credit_limit), tds_rate_pct: c.tds_rate_pct,
  };

  let savedId = id;
  if (id === null) {
    const { data: ins, error } = await db.from('customers').insert({ ...row, is_active: true }).select('id').single();
    if (error) return fail(friendlyDbError(error), { values });
    savedId = ins.id as number;
  } else {
    const { error } = await db.from('customers').update(row).eq('id', id);
    if (error) return fail(friendlyDbError(error), { values });
  }
  refreshAll();
  redirect(href(`/customers/${savedId}`, keptAsOf(fd)));
}

/** R9: customers are never deleted, only deactivated (and reactivated). */
export async function setCustomerActive(id: number, active: boolean, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const { error } = await db.from('customers').update({ is_active: active }).eq('id', id);
  if (error) return fail(friendlyDbError(error));
  refreshAll();
  return { ok: true, message: active ? 'Customer reactivated.' : 'Customer deactivated. It can no longer be given new invoices.' };
}
