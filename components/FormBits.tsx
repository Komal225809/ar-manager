'use client';

import { useActionState, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { initialState, type ActionState } from '@/lib/actions/state';
import { buttonClass, type ButtonVariant } from './ui';

export type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Problems returned by a server action, in plain language. */
export function FormErrors({ state }: { state: ActionState }) {
  if (state.ok && state.message) {
    return <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="status">{state.message}</div>;
  }
  if (!state.errors?.length) return null;
  return (
    <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
      {state.errors.length === 1 ? (
        state.errors[0]
      ) : (
        <ul className="list-disc pl-5">{state.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
      )}
    </div>
  );
}

export function FieldError({ state, name }: { state: ActionState; name: string }) {
  const e = state.fieldErrors?.[name];
  return e ? <p className="mt-1 text-xs text-red-700">{e}</p> : null;
}

export function SubmitButton({ children, variant = 'primary', pendingText = 'Saving…', disabled }: {
  children: ReactNode; variant?: ButtonVariant; pendingText?: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} className={buttonClass(variant)}>
      {pending ? pendingText : children}
    </button>
  );
}

/**
 * A one-button form for a server action (cancel, delete, set a flag). With `confirm`, the first
 * click asks for confirmation inline (the browser's confirm() is avoided on purpose).
 */
export function ActionButton({ action, label, confirm, variant = 'secondary', disabledReason, asof }: {
  action: FormAction; label: string; confirm?: string; variant?: ButtonVariant; disabledReason?: string | null; asof?: string | null;
}) {
  const [state, formAction] = useActionState(action, initialState);
  const [armed, setArmed] = useState(false);
  return (
    <form action={formAction} className="inline-flex flex-col gap-1">
      {asof && <input type="hidden" name="asof" value={asof} />}
      {disabledReason ? (
        <button type="button" disabled title={disabledReason} className={buttonClass(variant)}>{label}</button>
      ) : confirm && !armed ? (
        <button type="button" onClick={() => setArmed(true)} className={buttonClass(variant)}>{label}</button>
      ) : confirm ? (
        <span className="inline-flex flex-wrap items-center gap-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-sm">
          <span>{confirm}</span>
          <SubmitButton variant={variant === 'danger' ? 'danger' : 'primary'} pendingText="Working…">Yes, {label.toLowerCase()}</SubmitButton>
          <button type="button" onClick={() => setArmed(false)} className={buttonClass('secondary')}>No</button>
        </span>
      ) : (
        <SubmitButton variant={variant} pendingText="Working…">{label}</SubmitButton>
      )}
      {disabledReason && <span className="max-w-xs text-xs text-slate-500">{disabledReason}</span>}
      <FormErrors state={state} />
    </form>
  );
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass('secondary')}>
      Print
    </button>
  );
}

export const inputClass =
  'w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-slate-500 focus:outline-none disabled:bg-slate-100';
export const labelClass = 'block text-xs font-medium text-slate-600 mb-1';
