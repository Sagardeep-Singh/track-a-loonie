import { formatPlanPrice } from '@/lib/billing/format';
import {
  BODY_FONT,
  COLORS,
  escapeHtml,
  renderEmailHtml,
  type TransactionalEmail,
} from '@/lib/email/layout';

// The operator's zone. It is behind UTC, so the date never lands after the charge.
const DATE = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'long',
  timeZone: 'America/Vancouver',
});

/** The notice yearly subscribers get before their plan renews. */
export const buildRenewalNoticeEmail = ({
  appUrl,
  planName,
  renewsAt,
  amountDue,
  currency,
  supportEmail,
}: {
  appUrl: string;
  planName: string;
  renewsAt: Date;
  /** cents, from Stripe's upcoming invoice */
  amountDue: number;
  currency: string;
  supportEmail?: string;
}): TransactionalEmail => {
  const date = DATE.format(renewsAt);
  const price = formatPlanPrice(amountDue, currency);
  const settingsUrl = `${appUrl.replace(/\/$/, '')}/settings`;

  const subject = `Your ${planName} plan renews on ${date}`;
  const intro = `Your yearly ${planName} plan renews automatically on ${date}, and we'll charge ${price} to your saved card. If you do nothing, it will renew.`;
  const cancel = `Don't want to renew? Cancel in Settings before ${date} and you won't be charged. You'll keep ${planName} until then.`;
  const refund = `If you change your mind after it renews, ${supportEmail ? `email ${supportEmail}` : 'contact us'} and we'll end ${planName} and refund the unused part of the year.`;

  const paragraph = (value: string): string => `
            <p class="l-muted" style="margin:20px 0 0;font-family:${BODY_FONT};font-size:14px;line-height:1.6;color:${COLORS.inkMuted};">${escapeHtml(value)}</p>`;

  const html = renderEmailHtml({
    appUrl,
    subject,
    preheader: `We'll charge ${price}. You can cancel any time before then.`,
    heading: `${planName} renews on ${date}`,
    intro,
    buttonLabel: 'Manage your plan',
    buttonUrl: settingsUrl,
    detailsHtml: paragraph(cancel) + paragraph(refund),
    footer: `You're getting this email because you have a yearly ${planName} plan with Track a Loonie.`,
  });

  const text = [
    subject,
    '',
    intro,
    '',
    cancel,
    '',
    `Manage your plan: ${settingsUrl}`,
    '',
    refund,
  ].join('\n');

  return { subject, html, text };
};
