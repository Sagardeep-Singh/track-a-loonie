# First-run setup

## Problem

New sign-ups start with no accounts and no categories (on purpose, see
`lib/services/defaults.ts`). Nothing tells them that. The dashboard's empty state
sends them straight to Import CSV or Add manually, and both show an Account
dropdown with nothing in it, so the first transaction can't be saved. The empty
state copy also says the app "builds budgets from the categories it finds", which
it doesn't: budgets are set by the user.

## Decisions

- **Keep sign-ups empty.** No auto-provisioning. The user picks their own accounts,
  and starter categories are one click away rather than forced on them.
- **A setup card replaces the dashboard empty state** while the user has no account
  that takes transactions, or no categories. Three steps, each showing done or not:
  add an account (link to Accounts), add starter categories (one button, or make
  your own on Categories), then import a statement or add a transaction (enabled
  once an account exists).
- **Starter categories reuse `DEFAULT_CATEGORIES` and `DEFAULT_RULES`.**
  `addStarterCategories` creates only the names the user doesn't already have
  (case-insensitive) plus their rules, so a second click is harmless.
- **Every place that needs an account says so.** The Import page and the Log a
  transaction drawer and mobile sheet show a short "add an account first" notice
  with a link to Accounts instead of an empty dropdown. Balance-tracked accounts
  don't take transactions, so a user with only those sees the same notice.
- **Fix the empty state copy** for users who are set up but have no data yet.

## Checklist

- [x] `addStarterCategories` service + unit tests
- [x] `POST /api/categories/starter`
- [x] `FirstRunSetup` card on the dashboard
- [x] `NoAccountsNotice` on Import, the transaction form and the mobile sheet
- [x] Empty state copy
- [x] e2e: a new sign-up walks the setup card to a saved transaction
