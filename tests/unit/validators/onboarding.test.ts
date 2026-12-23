import { describe, expect, it } from 'vitest';
import { createStarterPlanSchema } from '@/lib/validators/onboarding';

const plan = { month: 202612, budgets: [{ name: 'Groceries', limitAmount: 400 }] };

describe('createStarterPlanSchema', () => {
  it('accepts a plan and trims names', () => {
    const parsed = createStarterPlanSchema.parse({
      ...plan,
      budgets: [{ name: ' Rent ', limitAmount: 1500.5 }],
    });
    expect(parsed.budgets).toEqual([{ name: 'Rent', limitAmount: 1500.5 }]);
  });

  it.each([
    ['no lines', { ...plan, budgets: [] }],
    ['a blank name', { ...plan, budgets: [{ name: '  ', limitAmount: 10 }] }],
    ['a zero amount', { ...plan, budgets: [{ name: 'Rent', limitAmount: 0 }] }],
    ['a month that is not YYYYMM', { ...plan, month: 12 }],
    [
      'the same category twice',
      {
        ...plan,
        budgets: [
          { name: 'Rent', limitAmount: 10 },
          { name: 'rent', limitAmount: 20 },
        ],
      },
    ],
  ])('rejects %s', (_name, input) => {
    expect(createStarterPlanSchema.safeParse(input).success).toBe(false);
  });
});
