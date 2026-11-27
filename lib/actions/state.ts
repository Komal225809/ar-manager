/** What every server action returns to its form. */
export interface ActionState {
  ok: boolean;
  /** Problems to show above the form, in plain language. */
  errors?: string[];
  /** The first problem for each field, keyed by input name. */
  fieldErrors?: Record<string, string>;
  /** A success message (for actions that do not redirect). */
  message?: string;
  /** Echo of the submitted values, so a failed form keeps what the user typed. */
  values?: Record<string, string>;
}

export const initialState: ActionState = { ok: false };

export const fail = (errors: string[] | string, extra: Partial<ActionState> = {}): ActionState => ({
  ok: false,
  errors: Array.isArray(errors) ? errors : [errors],
  ...extra,
});
