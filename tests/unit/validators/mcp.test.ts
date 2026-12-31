import { describe, expect, it } from 'vitest';
import {
  monthInputSchema,
  netWorthInputSchema,
  searchTransactionsInputSchema,
  trendsInputSchema,
} from '@/lib/validators/mcp';

describe('monthInputSchema', () => {
  it('takes a real YYYYMM month or nothing', () => {
    expect(monthInputSchema.safeParse({}).success).toBe(true);
    expect(monthInputSchema.safeParse({ month: 202612 }).success).toBe(true);
    for (const month of [202600, 202613, 2026, '202612', 202612.5]) {
      expect(monthInputSchema.safeParse({ month }).success).toBe(false);
    }
  });
});

describe('range inputs', () => {
  it('default, and refuse a range the service has no answer for', () => {
    expect(trendsInputSchema.parse({}).range).toBe(3);
    expect(netWorthInputSchema.parse({}).range).toBe(12);
    expect(trendsInputSchema.safeParse({ range: 24 }).success).toBe(false);
    expect(netWorthInputSchema.safeParse({ range: 3 }).success).toBe(false);
  });
});

describe('searchTransactionsInputSchema', () => {
  it('fills in every filter that was left out', () => {
    expect(searchTransactionsInputSchema.parse({})).toEqual({
      accountIds: [],
      categoryIds: [],
      payee: '',
      hideTransfers: false,
      uncategorizedOnly: false,
      limit: 50,
    });
  });

  it('refuses a bad date, a negative amount and an oversized page', () => {
    for (const input of [
      { from: '2026-02-30' },
      { to: 'yesterday' },
      { amountMin: -1 },
      { limit: 101 },
      { limit: 0 },
    ]) {
      expect(searchTransactionsInputSchema.safeParse(input).success).toBe(false);
    }
  });
});
