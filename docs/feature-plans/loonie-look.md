# Loonie look

Status: design proposed, waiting for the owner's approval. No screen changes until then.

## Goal

Give the app and the marketing site one look that comes from the loonie: an 11-sided coin replaces the round budget ring, and color only ever means budget status. The numbers and broken states found in the UI review are fixed as each screen is rebuilt.

Pictures, drawn with made-up data:

- [Overview, light](loonie-look/overview-light.png) and [dark](loonie-look/overview-dark.png)
- [Budgets](loonie-look/budgets-light.png)
- [Overview and Budgets on a phone](loonie-look/phones.png)

The site's half is in `docs/loonie-look.md` in `track-a-loonie-site`.

## User stories

- As someone checking in, I see what is left and how much I can spend per day before anything else.
- As someone with many budgets, I see the ones closest to or over their limit first.
- As someone who can't tell the colors apart, I can read every status from its words.
- As a visitor to the marketing site, I recognize the app after I sign up.

## Non-goals

- No schema, API route or auth changes.
- No new features. Categorize and the transaction form keep their current steps.
- No change to how budgets, transfers or savings are calculated.

## Design rules

1. The coin is the only bold element. Everything around it is plain rows and quiet cards.
2. Teal, brass and red mean fine, close and over. The logo is the only other use of brass. Links and suggested categories use teal.
3. Main buttons are ink, so they never look like a status.
4. Status is always written out too ("$17.07 left", "$74.36 over").

### Tokens

Both repositories use these names and values.

| Token          | Light     | Dark      | Use                                |
| -------------- | --------- | --------- | ---------------------------------- |
| `--paper`      | `#e8eeed` | `#0f1b1d` | Page                               |
| `--raised`     | `#fbfdfc` | `#18282a` | Cards, active menu item            |
| `--sunk`       | `#cfd8d6` | `#2c3f41` | Coin track, dividers               |
| `--ink`        | `#10211f` | `#e9f1ef` | Text, main button                  |
| `--on-ink`     | `#fbfdfc` | `#10211f` | Text on the main button            |
| `--muted`      | `#4a5c59` | `#9db1ae` | Secondary text                     |
| `--control`    | `#7b8c89` | `#6b807d` | Input and secondary button borders |
| `--lake`       | `#1b6a73` | `#5fb8c0` | Fine, links                        |
| `--lake-soft`  | `#d8e9ea` | `#17393d` | Teal chip background               |
| `--brass`      | `#b07d12` | `#d9a62e` | Close (coins and bars only), logo  |
| `--brass-text` | `#7a5400` | `#e3b546` | Close, as text                     |
| `--brass-soft` | `#f5e8c8` | `#3a2f12` | Close message background           |
| `--red`        | `#b0261f` | `#f0786c` | Over, errors, delete               |
| `--red-soft`   | `#f9e1de` | `#452220` | Error message background           |

Measured contrast: all text colors are at least 4.5:1 on `--paper`, `--raised` and their own soft background. `--control`, `--brass`, `--lake` and `--red` are at least 3:1 on `--paper` and `--raised`. Light brass is only 2.5:1 against the coin track, which is one reason for rule 4.

The category chart colors (`--chart-1` to `--chart-6`) stay as they are.

### Type, shape and spacing

- Overpass, through `next/font/google`, replaces Space Grotesk, Inter and IBM Plex Mono. Amounts use `tabular-nums`; its digits are equal width. Regex patterns use the system monospace font.
- Sizes: 12, 14, 15, 18, 25, 30 and 44 px. Nothing under 12 px.
- Cards have 20 px corners and no border. Buttons, inputs and menu items have 10 px corners.
- Buttons are 36 px tall on desktop and 44 px on phones. Focus is a 2 px teal outline everywhere.

### Status scale

| Status | When                   | Coin and bar | Text           |
| ------ | ---------------------- | ------------ | -------------- |
| Fine   | under 85% of the limit | `--lake`     | `--ink`        |
| Close  | 85% to 100%            | `--brass`    | `--brass-text` |
| Over   | more than 100%         | `--red`      | `--red`        |

One helper decides this for every screen. Savings goals always use teal, because a full goal is good news. "Behind plan" is written out.

## Components

| Component                     | Change                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/ui/coin.ts` (new)        | `coinPath(center, radius)`, `coinPoint(center, radius, fraction)` and `budgetStatus(spent, limit)`. Pure functions, covered by unit tests                                                                                                                                                                        |
| `components/ui/coin.tsx`      | Replaces `ring.tsx` and `budgets/budget-ring.tsx`. Props: `fraction`, `status`, `size`, `paceMarkerAt?`, `children?`. Uses `pathLength={100}`. At 100% it draws the closed path so no gap shows. Keeps the fill animation and reduced motion. Hidden from screen readers, since the text beside it says the same |
| `components/ui/logo-mark.tsx` | One brass coin at 72%. The tile, bare and spiral versions go                                                                                                                                                                                                                                                     |
| `components/ui/button.tsx`    | Ink, outlined, plain and delete versions, two heights, and a link version                                                                                                                                                                                                                                        |
| `components/ui/card.tsx`      | One corner size and two paddings                                                                                                                                                                                                                                                                                 |
| `components/nav/*`            | Overview, Transactions, Categorize, Budgets, Accounts and Trends, then a divider, then Import, Rules and Settings. Icons stay. The phone menu keeps its five items                                                                                                                                               |

The second, inner ring for overspending goes. The percentage in the coin (134%) and "$74.36 over" replace it.

### Overview

The first sentence depends on the month:

| Case                         | Sentence                                          |
| ---------------------------- | ------------------------------------------------- |
| Current month, money left    | "$11.38 a day gets you to December 31."           |
| Current month, last day      | "$11.38 left for today."                          |
| Current month, over in total | "You are $40.00 over for December."               |
| Past month                   | "You finished December $102.43 under." or "over." |
| No budgets                   | "Set a budget to see what you can spend."         |

It replaces the "spending faster" warning, which goes off as soon as rent is paid. "By category" stays, and moves next to "By day"; it isn't in the pictures. Zero-based budgeting keeps its own Overview and gets the same parts.

## Stages

One pull request each. The app keeps working after every stage.

- [ ] **0. Before starting:** merge #116 and #122, which change the same Overview, Budgets and Transactions files.
- [ ] **1. Foundation:** tokens, Overpass, coin, status helper, logo, icons, manifest and email colors, button, card, menu and focus. Every screen changes color here. Fixes contrast, the unreachable mobile Undo and the missing 404 and error pages.
- [ ] **2. Overview:** hero, daily sentence, budgets sorted by share used, By day, day panel, and the loading version. Fixes the hidden Net, the "Sep" tooltips and the unformatted balances.
- [ ] **3. Budgets:** limits, savings goals and zero-based budgeting. Fixes the mismatched colors and the unlabeled fields.
- [ ] **4. Transactions, Categorize, Accounts and Trends:** shared parts and wording. Fixes the Categorize count, the uncategorized filter, the phone balance chart and the delete account message.
- [ ] **5. Rules, Import, Settings and sign-in pages:** last, because #100 changes sign-in and #104 changes Settings.
- [ ] **6. Cleanup:** remove the old token names and any leftovers.

The site changes after stage 3, so its app preview shows screens that exist.

During stages 1 to 5, the old names (`--iris`, `--sky`, `--rose`) point at the new values, so screens that haven't been rebuilt still look right. `iris` alone appears 210 times in 56 files.

## Test plan

Unit:

- `coinPath` returns 11 corners with the first at the top, and `coinPoint` lands on a corner at every eleventh.
- `budgetStatus` at 0, 84.99%, 85%, 100%, one cent over, and a zero limit with and without spending.
- The daily sentence for every case in the table, including a 28-day month.
- Budgets sort by share used, with ties by name. A budget over its limit always appears.
- The token values in `globals.css` match the table above. The site has the same test.
- `preferences.test.ts` changes if the palettes go.

End to end, at 1440, 1024 and 390 px in both themes:

- Overview shows In, Out, Saved and Net inside the card at every width.
- The same budget has the same status on Overview and Budgets.
- After categorizing on a phone, Undo is on screen and works.
- An unknown address shows the app's own page with a link back.
- No accessibility violations on the main pages. This needs `@axe-core/playwright`, which the site already uses.
- The Cobalt check in `animations.spec.ts` is removed or kept to match the palette decision.

## Open question

- **Cobalt and Iris palettes.** They recolor buttons and rings, which no longer fits once color means status. Recommended: remove the palette choice and keep System, Light and Dark. People who picked Cobalt or Iris would move to the new look.
