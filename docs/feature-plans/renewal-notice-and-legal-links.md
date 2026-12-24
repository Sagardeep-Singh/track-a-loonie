# Renewal notice email and legal links

The Terms promise yearly subscribers an email 30 to 60 days before renewal, and people need to
see the Terms before they agree to them. BC requires that notice for renewals longer than 60 days.

## Behaviour

- The daily cron emails yearly subscribers from 45 days before renewal: the date (Vancouver time),
  the amount from Stripe's upcoming invoice, how to cancel, and the refund after renewal.
- One notice per renewal date. A failed send is logged and retried the next day, up to the
  renewal itself; under 30 days left is logged as late. If a send's outcome is unknown it's
  retried, since a rare duplicate beats a missed notice.
- Sent for yearly `ACTIVE` and `PAST_DUE` subscriptions that aren't ending, checked against
  Stripe right before sending. An unverified email address still gets it.
- Off when billing or email isn't set up. Runs even when push reminders are off or fail.
- With `TERMS_URL` / `PRIVACY_URL` set, sign-up, Google sign-in on the login page and `/upgrade`
  show one line linking to them (new tab, no checkbox). Unset, nothing shows, so a self-hosted
  install never shows someone else's terms. `SUPPORT_EMAIL` is the refund contact in the email.

Not included: refunds in the app, monthly notices, stored consent, price change notices.

## Schema

`Subscription.renewalNoticeFor` (nullable): the `currentPeriodEnd` the last notice was sent for.
Deploy the migration before the code.

## Test plan

- Service: 45 day boundary, late, already notified, next year, switched, cancelled or moved in
  Stripe since the last sync, one failure not stopping the rest, failed send not marked, off
  without billing or email.
- Email: date, amount, settings link, refund line with and without a support address, escaping.
- Cron route: a failure in one job doesn't stop the other; bad secret refused.
- Legal links helper: unset, blank, set.
- E2E: the line and its links on sign-up, with the form still usable.

## Checklist

- [x] Migration and schema
- [x] `previewRenewal` in the billing service, `renewalNotices` service, email template
- [x] Cron route runs both jobs independently
- [x] Legal line on sign-up, login (Google) and `/upgrade`
- [x] Env and README docs
- [x] Unit and e2e tests
