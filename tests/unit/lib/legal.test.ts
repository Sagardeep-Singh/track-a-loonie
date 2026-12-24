import { describe, expect, it } from 'vitest';
import { legalUrls, supportEmail } from '@/lib/http/legal';

const env = (vars: Record<string, string>): NodeJS.ProcessEnv => vars as NodeJS.ProcessEnv;

describe('legal settings', () => {
  it('are unset by default and when blank', () => {
    expect(legalUrls(env({}))).toEqual({ termsUrl: undefined, privacyUrl: undefined });
    expect(legalUrls(env({ TERMS_URL: ' ' })).termsUrl).toBeUndefined();
    expect(supportEmail(env({ SUPPORT_EMAIL: '' }))).toBeUndefined();
  });

  it('use the configured values, trimmed', () => {
    expect(
      legalUrls(
        env({ TERMS_URL: ' https://a.test/terms ', PRIVACY_URL: 'https://a.test/privacy' }),
      ),
    ).toEqual({ termsUrl: 'https://a.test/terms', privacyUrl: 'https://a.test/privacy' });
    expect(supportEmail(env({ SUPPORT_EMAIL: 'help@a.test' }))).toBe('help@a.test');
  });
});
