import { describe, expect, it } from 'vitest';
import { buildRenewalNoticeEmail } from '@/lib/email/renewal-notice-email';

const build = (supportEmail?: string) =>
  buildRenewalNoticeEmail({
    appUrl: 'https://ledger.test/',
    planName: 'Plus',
    // still May 1 in Vancouver
    renewsAt: new Date('2027-05-02T05:00:00.000Z'),
    amountDue: 4999,
    currency: 'cad',
    supportEmail,
  });

describe('buildRenewalNoticeEmail', () => {
  it('says when it renews, what it costs and how to cancel, in both parts', () => {
    const { subject, html, text } = build();
    expect(subject).toBe('Your Plus plan renews on May 1, 2027');
    for (const part of [html, text]) {
      expect(part).toContain('May 1, 2027');
      expect(part).toContain('C$49.99');
      expect(part).toContain('Cancel in Settings before May 1, 2027');
      expect(part).toContain('https://ledger.test/settings');
      expect(part).toContain('refund the unused part of the year');
    }
  });

  it('names the support address when there is one', () => {
    expect(build('help@ledger.test').text).toContain('email help@ledger.test and');
    expect(build().text).toContain('contact us and');
  });

  it('escapes the support address', () => {
    expect(build('<script>x</script>').html).not.toContain('<script>');
  });
});
