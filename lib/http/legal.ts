export type LegalUrls = { termsUrl?: string; privacyUrl?: string };

/**
 * The operator's Terms and Privacy pages. Unset by default: a self-hosted
 * install has its own operator, so it must never show someone else's terms.
 */
export const legalUrls = (env: NodeJS.ProcessEnv = process.env): LegalUrls => ({
  termsUrl: env.TERMS_URL?.trim() || undefined,
  privacyUrl: env.PRIVACY_URL?.trim() || undefined,
});

/** Where customers write for help, such as a refund. */
export const supportEmail = (env: NodeJS.ProcessEnv = process.env): string | undefined =>
  env.SUPPORT_EMAIL?.trim() || undefined;
