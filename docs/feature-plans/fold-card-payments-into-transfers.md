# Fold card payments into transfers

A card payment is money moving between the user's own accounts, so it's a
transfer on both legs. There's no plan to report "payments made this month",
so the separate card payment flag (`Transaction.isPayment`) goes away.

## Decisions

- Drop the column rather than hide it. The migration first marks every existing
  payment as a transfer, so totals don't change on deploy.
- Matching a bank withdrawal with income on a card flags both legs `isTransfer`
  (the behaviour before PR 122's payment pairing).
- Older exports (format v4 and earlier) still import: a row with
  `isPayment: true` comes in as a transfer. New exports are format v5.
- Transaction flag checkboxes (edit form, mobile quick add, filters dialog)
  become switches, backed by a real checkbox with `role="switch"`.
- The Match transfers dialog's Month preset covers the month the list is
  showing.

## Checklist

- [x] Migration: payments become transfers, then drop `isPayment`
- [x] Remove the flag from services, validators, filters, totals and badges
- [x] Remove "Card payment" and "Hide card payments" from the UI
- [x] Keep v4 exports importable
- [x] Shared `Switch` component for the transaction flags
- [x] Month preset follows the viewed month
- [x] Unit tests and the affected e2e specs updated
