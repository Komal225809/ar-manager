/**
 * Saves the six tables of the workspace to tests/fixtures/sample.json.
 * Reset the workspace first (docs/BRIEF.md section 3.2), then run:
 *   node --env-file=.env.local scripts/snapshot.ts
 * workspace_id and created_at are stripped, so the fixture never contains the workspace id.
 */
import { writeFileSync } from 'node:fs';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
const ws = process.env.AR_WORKSPACE_ID;
if (!url || !key || !ws) {
  throw new Error('Set SUPABASE_URL, SUPABASE_ANON_KEY and AR_WORKSPACE_ID (run with --env-file=.env.local).');
}

const tables = ['customers', 'invoices', 'credit_notes', 'receipts', 'allocations', 'notes'];
const out: Record<string, unknown[]> = {};
for (const t of tables) {
  const res = await fetch(`${url}/rest/v1/${t}?select=*&order=id`, {
    headers: { apikey: key, 'x-workspace': ws },
  });
  if (!res.ok) throw new Error(`${t}: ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as Record<string, unknown>[];
  out[t] = rows.map((row) => {
    const copy = { ...row };
    delete copy.workspace_id;
    delete copy.created_at;
    return copy;
  });
  console.log(`${t}: ${rows.length} rows`);
}
writeFileSync(new URL('../tests/fixtures/sample.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log('Wrote tests/fixtures/sample.json');
