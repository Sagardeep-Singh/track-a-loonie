import { describe, expect, it } from 'vitest';
import { formatPlanPrice, yearlySaving } from '@/lib/billing/format';

describe('yearlySaving', () => {
  it('is 12 monthly payments less the yearly price', () => {
    expect(formatPlanPrice(yearlySaving(499, 4999), 'cad')).toBe('C$9.89');
  });

  it('is never negative', () => {
    expect(yearlySaving(400, 5000)).toBe(0);
  });
});
