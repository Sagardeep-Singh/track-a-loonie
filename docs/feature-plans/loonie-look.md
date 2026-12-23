# Loonie look

Status: built. The owner approved the coin design without the loon on 2026-12-23, along with the fixes from the UI review.

## Goal

Give the app and the marketing site one look that comes from the loonie, and fix the problems found in the UI review while each screen is rebuilt.

Pictures, taken from the app with made-up data:

- [Overview, light](loonie-look/overview-light.png) and [dark](loonie-look/overview-dark.png)
- [Budgets](loonie-look/budgets-light.png)
- [Intro for new users](loonie-look/intro.png)
- [Overview, Budgets, Transactions and Categorize on a phone](loonie-look/phones.png)

The site's half is in `docs/loonie-look.md` in `track-a-loonie-site`.

## Design rules

1. The 11-sided gold coin is the one bold element. Its water is the money left, the marks around the large coin are the days left, and the same amount is always written beside it.
2. Status means the same thing everywhere: plain under 85% of the limit, gold from 85%, red over the limit. It is always written out too ("$17.07 left", "$74.36 over").
3. The sidebar and the month panel are deep green in both themes. Everything else is quiet cards and rows.
4. One typeface, Figtree, with equal-width digits for amounts. Nothing under 12 px.
5. Buttons, inputs and tabs have 10 px corners and are 44 px tall on phones. Each screen has one main button.

The token values are in `app/globals.css`. `tests/unit/lib/design-tokens.test.ts` checks the text contrast in both themes.

## Shared parts

| Part                                | Use                                                          |
| ----------------------------------- | ------------------------------------------------------------ |
| `lib/ui/coin.ts`, `ui/coin.tsx`     | The coin's shape, water level and day marks                  |
| `lib/ui/budget-status.ts`           | The one status scale                                         |
| `lib/ui/choice.ts`                  | Picked options and tabs                                      |
| `lib/dashboard/month-summary.ts`    | The sentence in the month panel, for every state of a month  |
| `ui/button.tsx`, `ui/row-action`    | Main, gold, secondary, plain and delete buttons, row actions |
| `ui/empty-state`, `ui/line-chart`   | Empty screens, and charts with readable labels on phones     |
| `ui/category-chip`, `field`'s error | Category labels and form errors                              |

## What changed

- [x] Colors, type, logo, icons, email layout, menu order (Accounts moves up beside Trends)
- [x] Overview: month panel with the coin, a daily amount, "Thinking of buying something?", In, Out, Saved and Net on every screen size
- [x] Budgets: limits, zero-based and savings goals share the coin and the status scale
- [x] Transactions: day headings, one "Add transaction" name everywhere, amount first in the form, rare settings under "More options"
- [x] Categorize: one tap applies a category, with Undo, on phones too
- [x] Accounts, Trends, Rules, Import, Categories and Settings use the shared parts
- [x] Intro for new users: take-home pay, monthly bills, then a plan they can adjust. It becomes this month's budgets
- [x] App pages for an unknown address and for a failed load
- [x] Unit and end to end tests

## Behavior changes to review

- The accent palette choice in Settings is gone, because gold and teal now carry meaning. Appearance (system, light, dark) stays.
- The Transactions totals leave out card payments and transfers until they are turned on under "Also count", so they agree with Overview.
- New Canadian accounts say "Chequing". The stored account type doesn't change.

No schema change. One new route, `POST /api/onboarding/plan`, creates the missing categories and the month's budgets for the intro.
