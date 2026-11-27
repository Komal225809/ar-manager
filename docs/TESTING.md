# Manual test script

Run these before every release, on the deployed site. Start from a freshly reset workspace (BRIEF section 3.2), and reset again when you finish.

## 0. Automated checks

- [ ] `npm test` passes (spot checks, daily control check, statements, helpers).
- [ ] `npm run build` succeeds with no TypeScript or ESLint errors.

## 1. Spot checks on screen (set the as-at date in the header)

| # | Where | As at | Expect |
|---|---|---|---|
| 1 | Invoice BWA/26-27/0001 | any | CGST ₹6,750.00, SGST ₹6,750.00, total ₹88,500.00, due 05-May-2026 |
| 2 | Invoice BWA/26-27/0002 | any | IGST ₹63,000.00, total ₹4,13,000.00 |
| 3 | Invoice BWA/26-27/0003 | 31-Aug-2026 | Outstanding ₹69,600.00, Overdue + Part-paid, 90 days past due, bucket 61–90 |
| 4 | Invoice BWA/26-27/0021 | 31-Aug / 06-Sep / 15-Sep-2026 | Due ₹88,500.00 / Overdue 2 days ₹88,500.00 / Paid |
| 5 | Customer C005 | 31-Aug-2026 | Outstanding ₹1,88,800.00, unapplied ₹1,00,000.00, net ₹88,800.00 Dr |
| 6 | Customer C005 | 12-Jul-2026 | Net ₹1,00,000.00 Cr |
| 7 | Invoice BWA/26-27/0007 | 31-Aug-2026 | Outstanding ₹3,000.00 |
| 8 | Statement C002, 01-Apr-2026 to 31-Aug-2026 | n/a | Opening ₹70,800.00 Dr, closing ₹2,23,000.00 Dr, 7 lines |
| 9 | Home → Needs attention | 31-Aug-2026 | C002 promise of 20-Jul-2026 listed under Broken promises |
| 10 | Home | several dates | No red "Control check failed" banner |

- [ ] BWA/26-27/0017 is **not** part-paid as at 31-Aug-2026 (allocation dated 05-Sep).
- [ ] BWA/26-27/0014 appears in the invoice list as Cancelled and is in no total.
- [ ] Changing the as-at date and then navigating keeps `?asof=` in the URL.

## 2. Record a part-payment with TDS, then check that everything agrees

1. Note C002's net balance (customer page) and the home-screen net receivable as at today.
2. **Record payment** for C002: bank ₹40,000.00. TDS should pre-fill ₹3,703.70 (10%). Change it to ₹3,700.00.
3. The suggestion puts ₹43,700.00 on BWA/26-27/0003 (oldest). Change it to ₹40,000.00, so ₹3,700.00 is left unapplied. Save.
4. Check:
   - [ ] The invoice page for BWA/26-27/0003 shows outstanding ₹29,600.00, still Part-paid.
   - [ ] The customer page shows the new receipt with ₹3,700.00 unapplied, and the net balance down by ₹43,700.00.
   - [ ] The home screen's net receivable is down by ₹43,700.00, and unapplied credit is up by ₹3,700.00.
   - [ ] The statement for C002 to today shows "Payment received ₹40,000.00" and "TDS deducted by you ₹3,700.00" on the same date; the closing balance equals the customer's net balance.
5. On the customer page, **Allocate unapplied credit**: allocate ₹3,700.00 to BWA/26-27/0003. Its outstanding becomes ₹25,900.00; unapplied returns to zero.
6. On the invoice page, **Remove** that allocation; the ₹3,700.00 is unapplied again.

## 3. Validation is caught before the database

- [ ] Record payment: allocate more than an invoice's open amount → plain message naming the invoice and the amount left. Nothing is saved.
- [ ] Record payment: allocations above bank + TDS → the Save button is disabled, and the message explains why.
- [ ] Credit note on BWA/26-27/0007 with taxable ₹2,600.00 → "more than the ₹3,000.00 still open"; ₹2,542.37 works (total ₹2,999.99).
- [ ] Cancel BWA/26-27/0007 → the button is disabled with the reason (allocations and a credit note).
- [ ] New customer with an existing code (C001), a bad email, or TDS 120 → field messages.
- [ ] Note with a promise date but no amount → "needs both a date and an amount".
- [ ] New invoice: C008 (inactive) is not offered; an invoice for C003 of ₹10,000.00 shows the over-limit warning but still saves.

## 4. Corrections

- [ ] Create a test invoice, then cancel it. It shows Cancelled, its number is not reused by the next invoice, and it is in no total.
- [ ] Delete a receipt that has no allocations (from the customer page). A receipt with allocations shows no Delete button.
- [ ] Mark a follow-up done; it leaves "Follow-ups due" on the home screen.
- [ ] Set and clear the disputed flag; the amber label follows in the lists.

## 5. Print and exports

- [ ] Statement → Print: A4, no navigation or buttons, with Brightwater's name and city, the customer, the period, the table and the ageing footer.
- [ ] Statement CSV is named `Statement_C002_2026-04-01_to_2026-08-31.csv`, opens in Excel with ₹-free plain amounts, and descriptions containing commas are quoted.
- [ ] Invoice list CSV reflects the current filters and as-at date.
- [ ] Ageing CSV totals match the home-screen totals row.

## 6. Finish

- [ ] Reset the workspace.
