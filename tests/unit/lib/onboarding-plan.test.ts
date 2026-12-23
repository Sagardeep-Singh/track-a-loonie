import { describe, expect, it } from 'vitest';
import { PLAN_STEP, suggestEveryday, sumPlan } from '@/lib/onboarding/plan';

describe('suggestEveryday', () => {
  it('splits what is left in whole steps and never plans more than there is', () => {
    const lines = suggestEveryday(2235.5);
    expect(lines.every((line) => line.amount % PLAN_STEP === 0)).toBe(true);
    expect(sumPlan(lines)).toBeLessThanOrEqual(2235.5);
    expect(sumPlan(lines)).toBeGreaterThan(0);
  });

  it('starts everything at zero when bills already take it all', () => {
    expect(sumPlan(suggestEveryday(0))).toBe(0);
    expect(sumPlan(suggestEveryday(-300))).toBe(0);
  });
});

describe('sumPlan', () => {
  it('adds in cents', () => {
    expect(
      sumPlan([
        { name: 'a', amount: 0.1 },
        { name: 'b', amount: 0.2 },
      ]),
    ).toBe(0.3);
  });
});
