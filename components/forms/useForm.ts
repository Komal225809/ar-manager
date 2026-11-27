'use client';

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { initialState, type ActionState } from '@/lib/actions/state';
import type { FormAction } from '../FormBits';

interface Options {
  /** Runs once after each successful save. */
  onSuccess?: () => void;
  /** Reset the (uncontrolled) form after each successful save. */
  resetOnSuccess?: boolean;
}

/**
 * Submits a form to a server action without React's automatic form reset, so a form that
 * fails validation keeps what the user typed.
 */
export function useForm(action: FormAction, options: Options = {}) {
  const [state, dispatch, pending] = useActionState(action, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const seen = useRef<ActionState>(initialState);
  const opts = useRef(options);
  useEffect(() => {
    opts.current = options;
  });

  useEffect(() => {
    if (state === seen.current) return;
    seen.current = state;
    if (!state.ok) return;
    if (opts.current.resetOnSuccess) formRef.current?.reset();
    opts.current.onSuccess?.();
  }, [state]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  }
  return { state, pending, onSubmit, formRef };
}
