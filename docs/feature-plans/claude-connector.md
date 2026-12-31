# Claude connector (MCP server)

Let a Plus user connect Claude to their Track a Loonie account. Claude can then import a CSV,
categorize it, point out anomalies, answer questions about spending and write reports.

Status: step 1 is built, on top of the Stripe plans PR (#104), which has to merge first. Connecting
the real Claude app to a preview is still to do.

## Decisions

Locked with the owner:

- **Plus only.** The whole connector, reads included.
- **#104 merges first.**
- **Schema changes are approved** for what is listed under "Schema".

Proposed here. They stand unless the owner objects:

- **Claude only at first.** Only client metadata on an allowlist of Anthropic hosts is accepted.
  Another agent is one more allowlist entry and a test pass, not a redesign.
- **The app calculates, Claude explains.** Totals and anomalies come from services, never from
  Claude adding up rows, so a report always agrees with the app.
- **Nothing irreversible.** No tool deletes an account, a category or a single transaction,
  changes settings, or exports everything. The only destructive tool undoes an import.
- **A lapsed plan pauses the connection, it doesn't delete it.** Tools answer with an upgrade
  message and work again on upgrade. Same idea as "read-only over limit" in #104.
- **Changing or resetting a password disconnects every app**, as it already signs out every device.
- **Notes are included** in what Claude can read. The consent page says so.
- **Read access only until there is something to write.** `budget:write`, the consent switch and the
  write scope check ship with the first write tools in step 3, so nobody approves changes Claude can't
  make yet. Claude then asks for the extra access.

## Non-goals

- Directory listing and real file uploads (step 5, separate spec).
- Budget, savings goal, reimbursement and quick-entry tools (see "Later").
- Saving reports in the app, or an in-app chat.
- Replacing the bring-your-own-key AI suggestions. They stay as they are.

## User stories

1. As a Plus user, I add the connector URL in Claude, sign in, see exactly what Claude will be able
   to do, and approve it.
2. As a user, I give Claude a CSV and the account it belongs to. I see the totals, duplicates and
   suggested categories before anything is saved.
3. As a user, I ask Claude to categorize what's left in my queue and to make rules for next time.
4. As a user, I ask what looks unusual this month and get specific transactions back.
5. As a user, I ask for a monthly review or a year summary, and its numbers match the app.
6. As a user, I see connected apps in Settings and can disconnect one. It stops working at once.
7. As a Free user, I'm told the connector is part of Plus and offered the upgrade.

## What a spike confirmed

The sign-in flow was run on 2026-12-31 against #104's schema on a local Postgres, with stubbed Claude
client metadata: sign in, consent, code exchange, `tools/list`, `tools/call` and refresh all worked,
and so did an `initialize` from a 2025-era MCP client. It also turned up these traps:

1. **The schema generator can't be run over our schema.** `auth generate` adds `@@map("user")`,
   `@@map("session")` and similar to existing models, which would rename live tables. Copy only the
   new models by hand.
2. **Generated ids have no default.** We set `generateId: false`, so each new model needs
   `@id @default(cuid())` or the first insert fails.
3. **The resource row fails to save by default.** Better Auth writes `allowedScopes: null`, which
   Prisma refuses for a Postgres list. Setting `allowedScopes` explicitly avoids it.
4. **Refresh tokens outlive the session and the consent.** Deleting either one doesn't stop a
   refresh. Only deleting the refresh token does.
5. **Discovery lives at the site root**, outside `/api/auth`, so it needs its own routes.

Not yet confirmed: the real Claude app connecting to a deployed preview. That is the exit check for
step 1.

## Architecture

```
Claude ── POST /api/mcp (Bearer token)
             │
             ├─ requireMcpAuth      signature, issuer, audience, expiry, read scope
             ├─ runTool             connection still active → Plus → write scope → rate limit
             ├─ Zod validator       lib/validators/mcp.ts
             └─ service             same services the app uses, scoped by userId
```

The endpoint is one more kind of route handler, so the usual rule holds: no business logic in tools.

### Packages

| Package                        | Version             | Why                                                          |
| ------------------------------ | ------------------- | ------------------------------------------------------------ |
| `better-auth`                  | 1.7.12 to `^1.7.32` | Peer requirement of the plugins below                        |
| `@better-auth/mcp`             | `^1.7.32`           | OAuth server and token checks                                |
| `@better-auth/cimd`            | `^1.7.32`           | Lets Claude identify itself without open client registration |
| `@modelcontextprotocol/server` | `^2`                | MCP SDK                                                      |
| `mcp-handler`                  | `^2`                | Runs the SDK in a Next.js route with no sessions or Redis    |

### New and changed files

| File                                                                | Change                                                                            |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `lib/auth/auth.ts`                                                  | Add `jwt()`, `mcp()` and `cimd()` before `nextCookies()`. Extend `DISABLED_PATHS` |
| `lib/auth/connector.ts`                                             | Resource URL, scopes, allowed client hosts                                        |
| `lib/auth/return-to.ts`                                             | Allow a return to our own authorize URL                                           |
| `app/.well-known/oauth-protected-resource/[[...path]]/route.ts`     | Passes the request to `auth.handler`                                              |
| `app/.well-known/oauth-authorization-server/api/auth/route.ts`      | Passes the request to `auth.handler`                                              |
| `app/api/mcp/route.ts`                                              | The endpoint. `POST` only, `maxDuration = 60`                                     |
| `app/connect/page.tsx`, `components/connect/consent-form.tsx`       | Consent page, laid out like `/upgrade`                                            |
| `lib/mcp/server.ts`, `lib/mcp/run-tool.ts`, `lib/mcp/read-tools.ts` | Tool registration and the shared wrapper                                          |
| `lib/services/connectedApps.ts`                                     | List, disconnect, revoke all, active check                                        |
| `components/settings/connected-apps-section.tsx`                    | On the AI tab in Settings                                                         |
| `lib/csv-import-rows.ts`                                            | CSV to import rows, moved out of `import-view.tsx`                                |
| `lib/services/importDrafts.ts`                                      | Preview and commit for the connector                                              |
| `lib/services/spendingLines.ts`                                     | Netting rules, moved out of `trends.ts`                                           |
| `lib/services/spendingSummary.ts`                                   | Grouped totals                                                                    |
| `lib/services/anomalies.ts`                                         | Anomaly rules                                                                     |
| `lib/services/categorize.ts`                                        | Add `categorizeTransactions` (bulk)                                               |

## Sign-in and consent

### Better Auth configuration

- `jwt({ disableSettingJwtHeader: true })`.
- `mcp({ ... })` with:
  - `resource`: `${appBaseUrl()}/api/mcp`. It must equal the URL users type into Claude exactly, so the
    address we publish has to be the canonical domain, with no redirect in front of it.
  - `resources`: one entry for that identifier, with `name` and an explicit `allowedScopes` (trap 3).
  - `loginPage: '/login'` and `consentPage: '/connect'`.
  - `scopes`: `offline_access`, `budget:read`, and `budget:write` from step 3.
  - `resourceSeedMode: 'merge'`, so the saved resource row picks up the new scope in step 3.
  - `accessTokenExpiresIn: 900`. Refresh tokens keep the 30-day default and rotate on use.
- `cimd({ ... })` with:
  - `metadataProfile: 'mcp-2026-07-28'`.
  - `fetchClientMetadataResource` from `@better-auth/cimd/node`, which guards against requests to
    private addresses.
  - `isMetadataDocumentUrlAllowed`: hosts `claude.ai` and `claude.com` only.
- Dynamic client registration stays off. It would let anyone create client rows. Claude uses client
  metadata when the server advertises support for it, which this setup does.
- Add to `DISABLED_PATHS`: `/token`, `/oauth2/userinfo`, and the client, consent and resource management
  endpoints (`/oauth2/create-client`, `/oauth2/update-client`, `/oauth2/delete-client`,
  `/oauth2/client/rotate-secret`, `/oauth2/get-client`, `/oauth2/get-clients`, `/oauth2/get-consent`,
  `/oauth2/get-consents`, `/oauth2/update-consent`, `/oauth2/delete-consent`, `/oauth2/consent` and
  everything under `/admin/oauth2/`). Our server code still reaches them through `auth.api`. Leave
  authorize, token, revoke, continue and `/jwks` open.

### Flow

1. The user adds `https://<app domain>/api/mcp` in Claude as a custom connector.
2. Claude gets a `401` that points to our metadata, then opens `/api/auth/oauth2/authorize`.
3. Signed out: Better Auth redirects to `/login` with the original request in the query. The login page
   rebuilds the authorize URL from it and carries it as `next`, for both email and Google.
   - `safeReturnTo` gains one more exact path, `/api/auth/oauth2/authorize`. It must stay a path-only
     allowlist, so `next` can never leave the site.
   - Drop Better Auth's own signing parameters (`sig`, `exp`, `ba_*`). Authorize signs a fresh set.
4. Signed in: Better Auth redirects to `/connect`.
5. The user approves. A server action calls `auth.api.oauth2Consent` with the signed query and the
   chosen scopes, then redirects to the URL it returns.

### Consent page

- Title: "Connect Claude to Track a Loonie". Shows the signed-in email with a "Not you?" sign-out link.
- Shows the client name and the host it will return to. For a `localhost` return address (Claude Code),
  add: "Only continue if you just started this from your own computer."
- "Claude will be able to": read accounts, transactions (payees, amounts and notes), categories,
  budgets and trends.
- From step 3, a switch, on by default: "Let Claude make changes: import transactions, set categories, add rules, and
  undo imports." Off means only `budget:read` is granted.
- "Your data is sent to Anthropic when Claude uses it. You can disconnect any time in Settings."
- Buttons: **Connect** and **Cancel**. Cancel returns `access_denied` to Claude.
- Free user: the page shows the existing `UpgradePrompt` in place of the form, so no token is issued.
- Expired or tampered query: "This connection request expired. Start again from Claude."

### Disconnecting

`connectedApps.ts`:

- `listConnectedApps(userId)`: client name, access level, connected date. One row per consent.
- `disconnectApp(userId, clientId)`: deletes that client's refresh tokens, access tokens and consent in
  one transaction (trap 4).
- `revokeAllApps(tx, userId)`: the same for every client. Called from `replacePasswordHash`, which both
  password change and reset go through.
- `isConnectionActive(userId, clientId)`: does a consent row exist? `runTool` checks this on every call,
  because a signed access token stays valid for up to 15 minutes after its refresh token is gone.

Deleting the user account already cascades to all of these rows.

## Plus gating

- Add `aiConnector` to `FEATURE_KEYS`, label "Claude connector", Stripe metadata key
  `feature_ai_connector`. Free is `false`, self-hosted (billing off) is `true`.
- **Avoid downgrading everyone.** `readStoredEntitlements` parses the whole stored JSON strictly and
  falls back to Free when a key is missing. Saved plans won't have the new key, so without a default
  every Plus subscriber would lose Plus on deploy. Make the new key `z.boolean().default(false)` in
  `entitlementsSchema`, and add a test using JSON saved before this change.
- Rollout: deploy, then set `feature_ai_connector=true` on the Stripe product. The `product.updated`
  webhook updates the saved plan. Until then the connector is simply off.
- `runTool` calls `assertFeature(userId, 'aiConnector')` before every tool.

## Schema

Two migrations, one per step that needs it.

**Step 1, `add_oauth_provider`:** `Jwks`, `OauthClient`, `OauthResource`, `OauthClientResource`,
`OauthRefreshToken`, `OauthAccessToken`, `OauthConsent`, `OauthClientAssertion`. Generate them into a
scratch copy, then copy the new models with these edits:

- `@id @default(cuid())` on every id (trap 2).
- No `@@map` on any model, new or existing (trap 1).
- Back-relations on `User` and `Session` named in our style (`oauthConsents`, and so on).
- Check that the migration SQL only contains `CREATE` statements and the new foreign keys.

**Step 3, `add_import_draft`:**

```prisma
/// A connector import that has been previewed and not saved yet. Holds the parsed rows so that
/// what the user approved is exactly what gets saved.
model ImportDraft {
  id          String    @id @default(cuid())
  userId      String
  accountId   String
  filename    String
  /// PreviewRow[] with dates as YYYY-MM-DD, plus a short row id
  rows        Json
  /// set when a commit claims the draft, so a retry can't import twice
  committedAt DateTime?
  /// what the commit returned, sent again on a retry
  result      Json?
  expiresAt   DateTime
  createdAt   DateTime  @default(now())

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  account Account @relation(fields: [accountId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([expiresAt])
}
```

None of these tables go in the user data export. Drafts are temporary and the rest are credentials.

## Tools

Rules for every tool:

- Name in snake_case, a `title`, and `readOnlyHint` or `destructiveHint`. Claude uses these to decide
  when to ask the user first.
- Descriptions say what the tool does and when to use it. They don't tell Claude how to behave.
- Input is validated by a Zod schema in `lib/validators/mcp.ts`, reusing existing schemas.
- Money is a string with two decimals. Dates are `YYYY-MM-DD`. Months are `YYYYMM`.
- Results are JSON text and stay under 60,000 characters. Lists have a limit and a cursor.
- Categories and accounts are returned with both id and name.

| Tool                      | Scope | Hint        | Service                                        | Step |
| ------------------------- | ----- | ----------- | ---------------------------------------------- | ---- |
| `list_accounts`           | read  | read-only   | `listAccounts`                                 | 1    |
| `list_categories`         | read  | read-only   | `listCategories`                               | 1    |
| `search_transactions`     | read  | read-only   | `getTransactionsPage`                          | 1    |
| `get_month_overview`      | read  | read-only   | `getOverviewData`                              | 1    |
| `get_trends`              | read  | read-only   | `getSpendingTrends`                            | 1    |
| `get_budgets`             | read  | read-only   | `listBudgets` or `getZbbMonth`, by budget mode | 1    |
| `get_net_worth`           | read  | read-only   | `getNetWorthHistory`                           | 1    |
| `summarize_transactions`  | read  | read-only   | `summarizeSpending` (new)                      | 2    |
| `preview_import`          | write | neither     | `createImportDraft` (new)                      | 3    |
| `commit_import`           | write | neither     | `commitImportDraft` (new)                      | 3    |
| `undo_import`             | write | destructive | `undoImportBatch`                              | 3    |
| `list_imports`            | read  | read-only   | `listImportBatches`                            | 3    |
| `list_uncategorized`      | read  | read-only   | `getCategorizeQueue`, paged                    | 3    |
| `categorize_transactions` | write | destructive | `categorizeTransactions` (new)                 | 3    |
| `list_category_rules`     | read  | read-only   | `listCategoryRules`                            | 3    |
| `create_category_rule`    | write | neither     | `createCategoryRule`                           | 3    |
| `find_anomalies`          | read  | read-only   | `findAnomalies` (new)                          | 4    |

`categorize_transactions` is marked destructive because it overwrites existing values, so Claude asks
first. "Neither" means it only adds.

There is no viewer time zone on these calls, since the app keeps it in a cookie. Tools that work on a
month take an explicit `month`, fall back to the current UTC month, and always return the month used.

### `summarize_transactions`

Input:

- `from`, `to`: dates, at most 24 months apart.
- `groupBy`: one or two of `month`, `category`, `payee`, `account`.
- `type`: `EXPENSE` (default) or `INCOME`.
- `accountIds`, `categoryIds`, `payee`: optional filters.
- `compareToPrevious`: optional. Adds the equal-length period just before.
- `limit`: 1 to 200 groups, default 50, largest first.

Output: total, transaction count and average, the groups with the same fields, and `otherTotal` for
groups past the limit, so the parts always add up to the whole.

The totals must match Trends. Move the netting out of `getSpendingTrends` into `spendingLines.ts` as one
function that returns lines of (date, month, category, payee, account, amount), and have both callers use
it. It covers the existing rules: transfers excluded, reimbursements by the user's setting, spread
expenses counted by monthly share, and goal-covered spending removed. A spread share counts in full in
its month, so when the user has spread expenses the range is widened to whole months and the result says so.

### `preview_import`

Input: `accountId`, `filename`, `csvText`, and an optional `mapping` (`dateColumn`, `dateFormat`,
`amountColumn`, or `creditColumn` and `debitColumn`, `payeeColumn`, `noteColumn`, `flipSigns`).

1. Reject more than 500 rows or 100,000 characters, with a link to the app's Import page. Claude has to
   write out the text it sends, so bigger files are slow and easier to get wrong. The app's own limit
   stays at 2,000 rows.
2. Parse with Papa Parse and the shared row builder. The existing guesses fill any column not mapped. If
   the date format is ambiguous or a column can't be found, return an error listing the headers and the
   choices, so Claude can ask the user.
3. Run `previewImport` for rules, duplicates and the filename check.
4. Save the draft for one hour. Delete the user's expired drafts, and keep at most five open ones.

Output:

- `draftId`, date range, rows read, rows that couldn't be read (with line numbers).
- Money in and money out, for checking against the statement.
- Duplicate count, filename warning, and the full category list.
- Every row: row id, date, payee, note, amount, type, suggested category, duplicate flag.

The description tells Claude to pass the file text unchanged. Duplicate matching compares payees exactly,
so a tidied-up payee would import twice.

### `commit_import`

Input: `draftId`, `categories` (row id and category id pairs), `excludeRowIds`, and
`confirmRepeatFilename`.

- Rows, amounts and dates come only from the draft. The input has no field that can change them.
- A row flagged as a duplicate is never imported here. The error points to the app's Import page, where
  the user can override it. The commit still runs `commitImport`'s own duplicate check.
- A repeated filename is refused unless `confirmRepeatFilename` is true. Many banks use the same name
  every month, so this has to be possible after asking the user.
- Claim the draft first with a conditional update on `committedAt`, so two parallel calls can't both
  import. A retry gets the saved result. If the import throws, release the claim.

Output: batch id, imported count, skipped count, and how many rows are still uncategorized. Trends,
Overview and Budgets need no extra step, since they are calculated on read.

### `categorize_transactions`

Input: 1 to 200 pairs of transaction id and category id (or null to clear).

`categorizeTransactions(userId, items)` checks that every transaction and category belongs to the user,
refuses transfer legs, then updates in one transaction grouped by category. It's all or nothing, and an
error names the ids that failed. It returns the previous category of each row, so Claude can put them back.

### `undo_import`

Wraps `undoImportBatch`. The description says that undo deletes the import's transactions and any edits
made to them since.

### `find_anomalies`

Input: `from` and `to`, at most three months apart. Output: anomalies sorted by dollar impact, 50 at most,
each with a type, the transaction ids, the amounts compared and a one-line reason.

It looks back 12 months before `from` and uses the same netted lines as Trends. Payees are compared after
lowercasing, trimming, and removing store numbers and trailing reference digits.

| Type                     | Rule                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `possible_double_charge` | Same account, payee and amount within 3 days. Skipped when that payee and amount already repeat this closely in the lookback, such as transit fares |
| `unusual_amount`         | At least 5 earlier charges, and the amount is over the median by more than 3 times the median absolute deviation, and by at least 50% and $20       |
| `price_increase`         | At least 3 earlier charges, monthly within 5 days, all within 2% of each other, and the new one is higher by more than 2%                           |
| `large_new_payee`        | First charge from this payee, over $100 and above the user's 95th percentile expense                                                                |
| `category_spike`         | At least 3 earlier full months, and the month is over their average by 50% and $50                                                                  |

These numbers are starting points, kept as named constants. A rule without enough history is skipped and
listed in `notEnoughData`, so Claude can say so instead of reporting that all is well.

## Errors

`runTool` turns service errors into tool results marked `isError`, with a message the user can act on.
Protocol errors are only for auth and malformed calls.

| Case                                        | Result                                                                      |
| ------------------------------------------- | --------------------------------------------------------------------------- |
| No token, or expired                        | `401` with the metadata pointer. Claude signs in again or refreshes         |
| Disconnected                                | "This connection was removed. Reconnect it in Claude's connector settings." |
| Not on Plus                                 | "The Claude connector is part of Plus. Upgrade at <app>/upgrade."           |
| Write tool with read-only access            | `403` `insufficient_scope`, so Claude can ask for more access               |
| `ServiceValidationError` and its subclasses | Its own message                                                             |
| Rate limited                                | "Too many requests. Try again in N minutes."                                |
| Anything else                               | Logged with a reference id. The user sees the id, not the error             |

## Security

- **Scoping.** `userId` comes only from the verified token's `sub`. No tool takes a user id.
- **Instructions hidden in data.** A payee or note can contain text written by a stranger. Results return
  it only as JSON field values, imports are previewed first, and no tool can move money or send anything.
- **Rate limits** through `checkRateLimit`, by user: 120 reads a minute, 30 writes a minute, 20 import
  previews an hour. Don't limit the token endpoint by IP. All of Claude's traffic comes from one shared
  range, so one busy user would block the others. Limit authorize by IP, since that is the user's browser.
- **Logging.** Tool name, user id, client id, duration and outcome. Never arguments, results or tokens.
- **Signing keys** are encrypted at rest with `BETTER_AUTH_SECRET`. Rotating that secret makes them
  unreadable, so step 1 adds a short runbook: clear `Jwks` after a rotation, and users reconnect.

## Before launch

- Privacy page (track-a-loonie-site): say that connecting Claude sends data to Anthropic under the user's
  own Claude account, and how to disconnect.
- Pricing page and Plus feature list: add the Claude connector.
- A short help page: the connector URL, how to add it in Claude, example requests, and the 500-row limit.

## Test plan

Unit (`tests/unit/`):

- `entitlements`: plan JSON saved without `aiConnector` keeps every other Plus feature.
- `return-to`: allows our authorize URL. Rejects `//evil.com`, absolute URLs, encoded slashes and other
  `/api` paths.
- `connectedApps`: disconnect removes tokens and consent for one client only, and never another user's.
  Password change and reset revoke everything.
- `run-tool`: order of checks, each error mapping, and no arguments or results in logs.
- `csv-import-rows`: the current import cases (split columns, card signs, date formats, bad lines) pass
  on the moved code.
- `importDrafts`: expiry, another user's draft, double commit, release after failure, duplicates can't be
  forced, repeat filename, row and size limits, balance-tracked account refused.
- `spendingSummary`: totals equal `getSpendingTrends` for the same months with transfers, both
  reimbursement settings, spread expenses and savings goals. Groups plus `otherTotal` equal the total.
- `categorizeTransactions`: another user's ids, transfer legs, all or nothing, previous values returned.
- `anomalies`: for each rule, one case that fires, one just under the limit, and one without enough history.

End to end (`tests/e2e/claude-connector.spec.ts`), with a local fixture serving client metadata:

- Signed out → login → consent → code → token → list tools → call a tool.
- The same path through sign-in from a second account shows only that account's data.
- Step 3: read-only consent, where a write tool answers `403`.
- Disconnect in Settings: the next call fails even though the access token hasn't expired.
- Preview, commit, see the rows in Transactions and Trends, undo.

The fixture needs a test-only way past the private-address guard. `E2E_CLIENT_METADATA_URL` is read at
module load, as `AI_ANTHROPIC_BASE_URL` is, and ignored when `VERCEL_ENV` is `production`. The host
allowlist still applies, since the client id stays a `claude.ai` URL. Billing is off in e2e, so the
no-Plus cases are unit tests.

Manual, on a Vercel preview at the end of each step: connect from Claude on the web and on a phone, and
from Claude Code, which returns to `localhost` on a changing port.

## Build order

One PR per step. Each is usable on its own.

### Step 1: connect and read

- [x] Upgrade Better Auth and confirm existing sign-in, sign-up and reset tests still pass
- [x] Migration `add_oauth_provider`
- [x] Plugins, disabled paths, discovery routes
- [x] Login return path for email and Google
- [x] `aiConnector` entitlement with a safe default
- [x] Consent page
- [x] `connectedApps` service, Settings section, revoke on password change
- [x] `/api/mcp`, `runTool`, and the seven read tools marked step 1
- [x] Unit and e2e tests
- [ ] Connect the real Claude app to the preview. Confirm which host serves Claude's client metadata

### Step 2: totals and reports

- [ ] Move netting into `spendingLines.ts` with no change to Trends output
- [ ] `summarizeSpending` and `summarize_transactions`

### Step 3: import and categorize

- [ ] Move CSV row building into `lib/csv-import-rows.ts` with no change to the Import page
- [ ] Migration `add_import_draft`, `importDrafts` service
- [ ] `categorizeTransactions`
- [ ] `budget:write`, the consent switch and the write scope check
- [ ] The import, categorize and rule tools

### Step 4: anomalies

- [ ] `findAnomalies` and its tool
- [ ] Try the thresholds on real data and adjust the constants

### Step 5: launch

- [ ] Privacy, pricing and help pages
- [ ] Set `feature_ai_connector=true` on the live Stripe product
- [ ] Decide on a directory listing, which would allow real file uploads

## Later

In the order I'd build them: set budgets, quick entry (which also covers photographed receipts), savings goal
check-in, reimbursement matching. A subscription audit and a cash flow check wait on
`recurring-transactions-and-subscriptions.md` and `cash-flow-forecast.md`.

## References

- [Claude: authentication for connectors](https://claude.com/docs/connectors/building/authentication.md)
- [Claude: build an MCP server, with size and time limits](https://claude.com/docs/connectors/building/index.md)
- [Claude: file uploads, directory-listed connectors only](https://claude.com/docs/connectors/building/files.md)
- [Claude: connector review checklist](https://claude.com/docs/connectors/building/review-criteria)
- [Better Auth: MCP plugin](https://better-auth.com/docs/plugins/mcp)
- [mcp-handler](https://github.com/vercel/mcp-handler)
