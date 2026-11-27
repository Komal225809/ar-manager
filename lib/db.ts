import 'server-only';
import { createClient } from '@supabase/supabase-js';

/** The only place that talks to Supabase. Server-only, so the workspace id never reaches the browser. */
export const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
  auth: { persistSession: false },
  global: { headers: { 'x-workspace': process.env.AR_WORKSPACE_ID! } },
});
