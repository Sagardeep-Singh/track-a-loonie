# Loonie look

Status: built. The owner picked the ring design on 2026-12-23 and approved the design system it follows, along with the fixes from the UI review.

## Goal

Give the app and the marketing site one look that comes from the loonie, and fix the problems found in the UI review while each screen is rebuilt.

Pictures, taken from the app with made-up data:

- [Overview, light](loonie-look/overview-light.png) and [dark](loonie-look/overview-dark.png)
- [Budgets](loonie-look/budgets-light.png)
- [Intro for new users](loonie-look/intro.png)
- [Overview, Budgets, Transactions and Categorize on a phone](loonie-look/phones.png)

The site's half is in `docs/loonie-look.md` in `track-a-loonie-site`.

## Design rules

1. The loonie's 11-sided ring is the one bold element. It fills by the share of the budget used, and the amount is always written inside it or beside it.
2. Color means the same thing everywhere: teal under 85% of the limit, brass from 85%, red over the limit. It is always written out too ("$17.07 left", "$74.36 over").
3. The main button is ink, one to a screen. Teal is for links and focus. Brass on its own is for shapes; words use the darker `--brass-text`.
4. Two typefaces. Sansita 800 is for headings and big amounts, never under 20 px. Radio Canada is for everything else, with equal-width digits for amounts and nothing under 13 px.
5. Lists sit straight on the page with ruled rows. Cards have no border, and only overlays have a shadow.
6. Buttons, inputs and tabs have 10 px corners and are 44 px tall on phones.

The token values are in `app/globals.css`. `tests/unit/lib/design-tokens.test.ts` checks the text contrast in both themes.

## Shared parts

| Part                                | Use                                                         |
| ----------------------------------- | ----------------------------------------------------------- |
| `lib/ui/ring.ts`, `ui/ring.tsx`     | The ring's shape, fill and line, and the amount inside it   |
| `ui/section.tsx`                    | A heading, one link and ruled rows                          |
| `lib/ui/budget-status.ts`           | The one status scale                                        |
| `lib/ui/choice.ts`, `ui/switch.tsx` | Picked options, tabs and on/off settings                    |
| `lib/dashboard/month-summary.ts`    | The amount and sentence in the month panel, for every state |
| `ui/button.tsx`, `ui/row-action`    | Main, secondary, plain, suggested and delete buttons        |
| `ui/empty-state`, `ui/line-chart`   | Empty screens, and charts with readable labels on phones    |
| `ui/category-chip`, `field`'s error | Category labels and form errors                             |

## What changed

- [x] Colors, type, logo, icons, email layout, menu order (Accounts moves up beside Trends)
- [x] Overview: month panel with the ring, a daily amount, the budget that is over, and In, Out, Saved and Net on every screen size
- [x] Overview: budgets with the tightest first, and up to three transactions that a rule can sort, each with one tap and Undo
- [x] Budgets: limits, zero-based and savings goals share the ring and the status scale
- [x] Transactions: day headings, one "Log a transaction" name everywhere, amount first in the form, rare settings under "More options"
- [x] Categorize: one tap applies a category, with Undo, on phones too
- [x] Accounts, Trends, Rules, Import, Categories and Settings use the shared parts
- [x] Intro for new users: take-home pay, monthly bills, then a plan they can adjust. It becomes this month's budgets
- [x] Month selector: the month's name opens a 12-month grid, arrows step to the month before and after, in the same corner of every screen
- [x] App pages for an unknown address and for a failed load
- [x] Unit and end to end tests

## Behavior changes to review

- The accent palette choice in Settings is gone, because gold and teal now carry meaning. Appearance (system, light, dark) stays.
- The Transactions totals leave out transfers, card payments included, until they are turned on under "Also count", so they agree with Overview.
- "Uncategorized" on Transactions leaves out transfers, because they never need a category.
- The "Thinking of buying something?" slider from the first version of this change is gone.
- New Canadian accounts say "Chequing". The stored account type doesn't change.

No schema change. One new route, `POST /api/onboarding/plan`, creates the missing categories and the month's budgets for the intro.
