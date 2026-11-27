import { z } from 'zod';
import { isValidIsoDate } from './ar/dates';
import { parseRupees } from './format';

/** Shared zod pieces for server actions. Amounts are typed in rupees and come out as paise. */

export const zDate = (label: string) =>
  z.string().trim().refine(isValidIsoDate, { error: `${label} must be a valid date.` });

export const zOptionalDate = (label: string) =>
  z.string().trim().optional().transform((s) => (s ? s : null))
    .refine((s) => s === null || isValidIsoDate(s), { error: `${label} must be a valid date.` });

export const zAmount = (label: string) =>
  z.string().trim().transform((s, ctx) => {
    const p = parseRupees(s);
    if (p === null) {
      ctx.addIssue({ code: 'custom', message: `${label} must be an amount in rupees, with at most 2 decimals.` });
      return z.NEVER;
    }
    return p;
  });

export const zOptionalAmount = (label: string) =>
  z.string().trim().optional().transform((s, ctx) => {
    if (!s) return null;
    const p = parseRupees(s);
    if (p === null) {
      ctx.addIssue({ code: 'custom', message: `${label} must be an amount in rupees, with at most 2 decimals.` });
      return z.NEVER;
    }
    return p;
  });

export const zId = (label: string) =>
  z.coerce.number({ error: `Choose a ${label}.` }).int().positive({ error: `Choose a ${label}.` });

/** FormData → plain object of strings (the first value of each key). */
export function formObject(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (!(k in o) && typeof v === 'string') o[k] = v;
  return o;
}

/** The first message for each field, and every message as a list. */
export function issues(err: z.ZodError): { fieldErrors: Record<string, string>; errors: string[] } {
  const fieldErrors: Record<string, string> = {};
  const errors: string[] = [];
  for (const i of err.issues) {
    const key = i.path.map(String).join('.') || '_';
    if (!(key in fieldErrors)) fieldErrors[key] = i.message;
    errors.push(i.message);
  }
  return { fieldErrors, errors };
}
