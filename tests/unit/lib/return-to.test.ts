import { describe, expect, it } from 'vitest';
import { authorizeReturnTo, hasExpired, nextQuery, safeReturnTo } from '@/lib/auth/return-to';

describe('safeReturnTo', () => {
  it('allows the upgrade page, with or without a price', () => {
    expect(safeReturnTo('/upgrade')).toBe('/upgrade');
    expect(safeReturnTo('/upgrade?price=price_123')).toBe('/upgrade?price=price_123');
  });

  it('allows our authorize URL, and no other API path', () => {
    const authorize = '/api/auth/oauth2/authorize?client_id=https%3A%2F%2Fclaude.ai%2Fc&scope=a+b';
    expect(safeReturnTo(authorize)).toBe(authorize);
    for (const refused of [
      '/api/auth/oauth2/authorize',
      '/api/auth/oauth2/authorize/../sign-out?a=b',
      '/api/auth%2Foauth2/authorize?a=b',
      '/api/auth/sign-out?a=b',
      '//evil.example/api/auth/oauth2/authorize?a=b',
      'https://evil.example/api/auth/oauth2/authorize?a=b',
      '/api/auth/oauth2/authorize?a=b#https://evil.example',
    ]) {
      expect(safeReturnTo(refused)).toBe('/dashboard');
    }
  });

  it('falls back to the dashboard for anything else', () => {
    expect(safeReturnTo(null)).toBe('/dashboard');
    expect(safeReturnTo('https://evil.example/upgrade')).toBe('/dashboard');
    expect(safeReturnTo('//evil.example')).toBe('/dashboard');
    expect(safeReturnTo('/upgrade/../settings')).toBe('/dashboard');
    expect(safeReturnTo('/settings')).toBe('/dashboard');
  });
});

describe('nextQuery', () => {
  it('encodes an allowed path and drops anything else', () => {
    expect(nextQuery('/upgrade')).toBe('?next=%2Fupgrade');
    expect(nextQuery('/settings')).toBe('');
    expect(nextQuery(undefined)).toBe('');
  });
});

describe('authorizeReturnTo', () => {
  const request = {
    response_type: 'code',
    client_id: 'https://claude.ai/client.json',
    scope: 'budget:read offline_access',
    resource: ['https://app.example/api/mcp'],
    exp: '1',
    ba_iat: '1',
    ba_param: ['scope', 'resource'],
    sig: 'abc',
  };

  it("rebuilds the authorize URL without Better Auth's signature", () => {
    const target = authorizeReturnTo(request);
    const query = new URLSearchParams(target?.split('?')[1]);

    expect(target).toMatch(/^\/api\/auth\/oauth2\/authorize\?/);
    expect([...query.keys()]).toEqual(['response_type', 'client_id', 'scope', 'resource']);
    expect(query.get('scope')).toBe('budget:read offline_access');
    expect(safeReturnTo(target)).toBe(target);
  });

  it('drops a request to sign in again, which would loop, and keeps other prompts', () => {
    const query = (prompt: string): URLSearchParams =>
      new URLSearchParams(authorizeReturnTo({ ...request, prompt, max_age: '0' })?.split('?')[1]);

    expect(query('login').has('prompt')).toBe(false);
    expect(query('login consent').get('prompt')).toBe('consent');
    expect(query('login').has('max_age')).toBe(false);
  });

  it('is undefined for an ordinary visit to the login page', () => {
    expect(authorizeReturnTo({ passwordReset: '1' })).toBeUndefined();
  });
});

describe('hasExpired', () => {
  it('compares exp, in seconds, with now, and treats a missing one as expired', () => {
    const now = new Date(1_000_000);
    expect(hasExpired(new URLSearchParams('exp=1001'), now)).toBe(false);
    expect(hasExpired(new URLSearchParams('exp=999'), now)).toBe(true);
    expect(hasExpired(new URLSearchParams(''), now)).toBe(true);
  });
});
