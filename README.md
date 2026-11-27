# AR Manager

An accounts receivable tool for Brightwater Advisory Pvt. Ltd. (fictional). It shows who owes money, how late each payment is, and what to do about it, correct to the paisa as at any date you pick. The brief is in [docs/BRIEF.md](docs/BRIEF.md).

## What it does

| Area | Screens |
|---|---|
| **Overdue at a glance** (`/`) | Summary figures (outstanding, unapplied credit, net receivable, overdue and its %, DSO, overdue count), ageing by customer with click-through, overdue invoices in red (longest first), and a *Needs attention* panel: over-limit customers, broken promises, follow-ups due, unapplied credit. Ageing CSV export. |
| **Customers** (`/customers`, `/customers/new`, `/customers/[id]`, `/customers/[id]/edit`) | Searchable, filterable, sortable list with balance, overdue and % of limit used. Add and edit with validation. Deactivate and reactivate. The customer page has the profile, balance, a one-line ageing, an over-limit warning, invoices, receipts (delete when unallocated), allocation of unapplied credit, and a notes timeline with follow-ups and promises. |
| **Invoices** (`/invoices`, `/invoices/new`, `/invoices/[id]`) | List with filters (customer, status including Cancelled, disputed, date range, ageing bucket), number search, sorting, a totals row and CSV export. Create with a live preview of the tax split, total, due date, next number and credit-limit warning. The invoice page has the tax breakdown, position as at D, allocations (removable), credit notes (raise one), notes, the disputed flag and cancellation. |
| **Record payment** (`/receipts/new`) | Bank amount, pre-filled TDS, mode and reference. Open invoices get an oldest-first suggestion you can edit; the rest stays unapplied. The receipt and its allocations are saved together. |
| **Statement** (`/statement?customer=C002&from=…&to=…`) | On screen, printable on A4 (Print button) and as CSV. Opening balance, lines with running balance, closing balance, and an ageing footer with unapplied credit. |

Every screen respects the **as-at date** in the header (`?asof=YYYY-MM-DD`, default today in Asia/Kolkata). Navigation keeps it.

## How it is built

- **Next.js 16 (App Router, TypeScript)** with **Cache Components**, **Tailwind CSS**, **zod**, **Vitest**, and the shared **Supabase** database via `@supabase/supabase-js`.
- **`lib/ar/`: every financial calculation, as plain functions in whole paise.** Screens call it and display the result; nothing is added up in a component. The loader converts rupees to paise once, as rows arrive.
  - `positions.ts`: invoice, receipt and customer positions (R11–R13), the R14 control check, totals.
  - `statement.ts` (R15), `notes.ts` (R16), `summary.ts` (DSO, R17, and the headline figures).
  - `gst.ts`, `dates.ts`, `numbering.ts`: GST split (R3), due dates (R2), FY numbering (R4).
  - `rules.ts`: checks run before any write (R6–R9), with plain-language messages: allocation limits, credit-note limit, cancellation and deletion blockers, oldest-first suggestion, TDS pre-fill, credit-limit check.
  - `lists.ts`: the rows behind the invoice and customer lists (shared by the screens and the CSV exports).
- **`lib/db.ts`** is the only Supabase client. It is `server-only`, so the workspace id never reaches the browser. Pages are server components; writes are server actions in `lib/actions/` that validate with zod, check the rules with `lib/ar`, write, then revalidate.
- **Recording a payment** inserts the receipt, then all allocations in one array insert. If that fails, the receipt is deleted again (the API has no transactions). Document numbers are recalculated and retried once on a duplicate-key collision.

## Running it

1. Node.js 20.9+ (developed on Node 26).
2. Create `.env.local` in the project root:
   ```dotenv
   SUPABASE_URL=https://jxllwhrinqlzvydzrscs.supabase.co
   SUPABASE_ANON_KEY=<anon key from docs/BRIEF.md section 3.1>
   AR_WORKSPACE_ID=<your workspace id>
   ```
3. `npm install`, then `npm run dev` and open http://localhost:3000.

On Vercel, add the same three environment variables and redeploy.

## Tests

```bash
npm test           # Vitest, offline, against tests/fixtures/sample.json
```

- `tests/spot-checks.test.ts`: the ten spot checks from the brief.
- `tests/calculations.test.ts`: `balanceCheck` is empty **for every day** from 2026-01-01 to 2026-10-31; every statement's closing balance equals `balanceByDocuments` for its To date (every customer, several periods); bucket boundaries; GST rounding; due dates; numbering (including FY restart and cancelled numbers); promises and follow-ups; DSO against an independent formula on every day; the write-side rules. It also checks that every stored due date, GST amount and total in the sample data equals what our functions calculate.
- `tests/helpers.test.ts`: money and date formatting, Dr/Cr, rupee parsing, CSV quoting and BOM, `asof` parsing and the India-timezone default.

**Refreshing the fixture:** reset the workspace (brief section 3.2), then run `node --env-file=.env.local scripts/snapshot.ts`. The script strips `workspace_id` so the fixture never contains it.

The manual pre-release checks are in [docs/TESTING.md](docs/TESTING.md).

## Assumptions

- **GST rate.** R3 says 18%, so it is the default. The invoice form also offers 0, 5, 12 and 28%, because the schema stores a rate per invoice. Halves round up per component.
- **Credit-note split** follows how the invoice was taxed (CGST+SGST or IGST). Only an invoice with no GST at all falls back to the customer's state.
- **Lifetime limits for writes.** The R6/R7 caps (allocations plus credit notes ≤ invoice total; allocations ≤ receipt settlement) count every allocation and credit note, whatever its date, as the database does. The as-at date affects only what is displayed.
- **TDS pre-fill** = bank × tds% ÷ (100 + GST% − tds%). That is the customer's TDS rate on the taxable value inside the settlement, so ₹81,000 at 10% pre-fills ₹7,500. The user always saves what was actually deducted.
- **Receipt-form allocations** are dated the receipt date, so only invoices dated on or before it are offered. Later invoices can be settled from the customer page (*Allocate unapplied credit*) with a later allocation date.
- **Credit-limit warning** uses the customer's net balance as at the later of today and the invoice date, plus the new invoice's total. It warns and never blocks.
- **DSO** shows "—" when S is zero, and also when S is negative (possible only if credit notes in the window exceed sales), where DSO has no meaning.
- **Promise status** counts all of the customer's receipts in the window, not only those allocated to the promised invoice, as R16 states.
- **Customer list "balance"** is the R13 net balance; "limit used" is net balance ÷ credit limit.
- **Ageing table** on the home screen lists customers with any outstanding or unapplied credit; the totals row covers all customers.
- **New documents default to today's date** (India), not the as-at date.
- **A receipt reference is required**, since every mode allowed (NEFT, RTGS, IMPS, UPI, Cheque) has one.
- **GSTIN** is checked as exactly 15 letters and digits, with no checksum validation. Customer codes may use letters, digits, `-` and `_`.
- **`?asof=` is removed from the URL when you pick today**, so a plain bookmark always means "today". Any other date stays in the URL.
- **Statement lines.** Payment lines read "Payment received (mode, reference)". The CSV writes balances as an absolute amount plus a Dr/Cr column.

## Known gaps

- No browser end-to-end tests. Write paths are covered by the rule tests and the manual script in docs/TESTING.md.
- Credit notes cannot be removed (the database forbids it), so a wrong credit note needs a fresh invoice to correct.
- The whole data set loads on every request (as the brief prescribes). That is fine for hundreds of rows, but needs server-side filtering at real scale.

## What I would do next

- Playwright tests for the main flows (record a part-payment with TDS, raise a credit note, cancel).
- Remember the last-used filters per list, and add pagination for large data sets.
- An optional "pay these invoices" mode that pre-fills the bank amount from selected invoices, net of expected TDS.
