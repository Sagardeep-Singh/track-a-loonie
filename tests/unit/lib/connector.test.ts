import { describe, expect, it } from 'vitest';
import { isAllowedClientUrl } from '@/lib/auth/connector';

describe('isAllowedClientUrl', () => {
  it('accepts client metadata published by Claude', () => {
    expect(isAllowedClientUrl('https://claude.ai/oauth/client.json')).toBe(true);
    expect(isAllowedClientUrl('https://claude.com/oauth/client.json')).toBe(true);
  });

  it.each([
    'http://claude.ai/client.json',
    'https://claude.ai.evil.example/client.json',
    'https://evil.example/claude.ai',
    'https://claude.ai@evil.example/client.json',
    'https://claude.ai:8443/client.json',
    'not a url',
  ])('refuses %s', (url) => {
    expect(isAllowedClientUrl(url)).toBe(false);
  });
});
