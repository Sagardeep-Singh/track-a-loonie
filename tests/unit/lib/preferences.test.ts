import { describe, expect, it } from 'vitest';
import { isAppearance } from '@/lib/preferences';

describe('isAppearance', () => {
  it('accepts known appearance values', () => {
    expect(isAppearance('system')).toBe(true);
    expect(isAppearance('light')).toBe(true);
    expect(isAppearance('dark')).toBe(true);
  });

  it('rejects unknown or missing values', () => {
    expect(isAppearance('midnight')).toBe(false);
    expect(isAppearance(null)).toBe(false);
  });
});
