/**
 * Turns a database error into plain language (section 4.6). Messages raised by the database's
 * own rules are already readable and are passed through; constraint names are translated.
 */
interface DbError {
  message: string;
  code?: string;
}

const CONSTRAINTS: [RegExp, string][] = [
  [/total_equals_taxable_plus_gst/, 'The total must equal the taxable value plus GST. Please re-enter the amounts.'],
  [/igst.*(cgst|sgst)|(cgst|sgst).*igst|gst_split/i, 'A document cannot charge IGST together with CGST and SGST.'],
];

export function isDuplicateKey(e: DbError | null | undefined): boolean {
  return !!e && (e.code === '23505' || /duplicate key/i.test(e.message));
}

export function friendlyDbError(e: DbError | string): string {
  const msg = typeof e === 'string' ? e : e.message;
  for (const [re, text] of CONSTRAINTS) if (re.test(msg)) return text;
  if (/duplicate key/i.test(msg)) {
    if (/code/i.test(msg)) return 'That customer code is already used. Choose another.';
    return 'That document number has just been used by another save. Please try again.';
  }
  if (/permission denied/i.test(msg)) {
    return 'Customers, invoices and credit notes cannot be deleted. Deactivate the customer or cancel the invoice instead.';
  }
  if (/violates foreign key/i.test(msg)) return 'This record is linked to others, so it cannot be changed that way.';
  const check = /violates check constraint "([^"]+)"/.exec(msg);
  if (check) return `The database rejected a value (${check[1].replace(/_/g, ' ')}). Please check the form.`;
  if (/fetch failed|network|timeout/i.test(msg)) return 'Could not reach the database. Check your connection and try again.';
  return msg;
}
