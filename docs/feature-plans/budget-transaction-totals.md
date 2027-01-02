# Budget totals and transaction links

## Problem

Budgets and Transactions can show two totals for the same category and month, and the
zero-based Budgets screen has no way to reach the transactions behind a category.

## Why the totals differ

- **Spread expenses**: Budgets counts a monthly share, Transactions lists the whole payment in
  the month it was paid.
- **Zero-based accounts and transfers**: accounts outside the budget aren't counted, and
  categorized transfers to them (savings) are.
- **Overpaid reimbursements** (expense-month setting): the excess lowered the rest of the
  category's spending. This was a bug.
- **Money in**: income in a category never lowers its spending, but it does change Net.

## Decisions

- Transactions stays a cash ledger (see `spread-expenses.md`). When it's filtered to one
  category and one whole month and the totals differ, the totals card says what Budgets counts
  and why.
- Owner request: money paid back in the expense's own month comes off the category's budget
  spending, in both budgeting modes. Only the linked amount comes off, and a later
  reimbursement still leaves the past month alone by default (`reimbursement-month-attribution.md`).
- Overview totals and Trends keep the existing reimbursement rules; Overview's budget list
  follows Budgets.

## Checklist

- [x] Cap reimbursements at the expense amount
- [x] `listBudgetReimbursedAmounts`, used by limits and zero-based
- [x] `budgetComparison.ts` and the note in `TransactionTotals`
- [x] Category links on zero-based Budgets, visible "View transactions" on limit cards
- [x] Unit tests and e2e
