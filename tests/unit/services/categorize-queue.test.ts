import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    categoryRule: { findMany: vi.fn() },
    transaction: { findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn() },
  },
}));

vi.mock('@/lib/db/prisma', () => ({ prisma: prismaMock }));

const { getCategorizeProgress, getCategorizeQueue, getFrequentCategoryIds } =
  await import('@/lib/services/categorize');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getCategorizeQueue', () => {
  // Date labels drop the year only for the current one, so pin it.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-15T12:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('attaches the lowest-priority matching rule as a suggestion, and leaves unmatched rows without one', async () => {
    prismaMock.categoryRule.findMany.mockResolvedValue([
      {
        categoryId: 'cat-1',
        matchText: 'whole foods',
        priority: 0,
        category: { name: 'Groceries' },
      },
    ]);
    prismaMock.transaction.findMany.mockResolvedValue([
      {
        id: 't1',
        payee: 'Whole Foods #12',
        note: null,
        amount: 42.5,
        type: 'EXPENSE',
        date: new Date('2026-03-05'),
        account: { name: 'Checking' },
      },
      {
        id: 't2',
        payee: 'Mystery Charge',
        note: null,
        amount: 10,
        type: 'INCOME',
        date: new Date('2026-03-06'),
        account: { name: 'Checking' },
      },
    ]);

    const result = await getCategorizeQueue('user-1');

    expect(result).toEqual([
      {
        id: 't1',
        payee: 'Whole Foods #12',
        meta: 'Checking, Thu, Mar 5',
        amount: '42.50',
        type: 'EXPENSE',
        suggestedCategoryId: 'cat-1',
        suggestedCategoryName: 'Groceries',
        why: 'A rule matches "whole foods" in this transaction.',
      },
      {
        id: 't2',
        payee: 'Mystery Charge',
        meta: 'Checking, Fri, Mar 6',
        amount: '10.00',
        type: 'INCOME',
        suggestedCategoryId: null,
        suggestedCategoryName: null,
        why: null,
      },
    ]);
    expect(prismaMock.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'user-1',
          categoryId: null,
          skippedAt: null,
          isTransfer: false,
        },
      }),
    );
  });

  it('excludes transactions that have been skipped', async () => {
    prismaMock.categoryRule.findMany.mockResolvedValue([]);
    prismaMock.transaction.findMany.mockResolvedValue([]);

    await getCategorizeQueue('user-1');

    expect(prismaMock.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ skippedAt: null }),
      }),
    );
  });

  it('narrows to the selected period, with an inclusive end date', async () => {
    prismaMock.categoryRule.findMany.mockResolvedValue([]);
    prismaMock.transaction.findMany.mockResolvedValue([]);

    await getCategorizeQueue('user-1', { from: '2026-09-01', to: '2026-09-30' });

    expect(prismaMock.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          date: {
            gte: new Date('2026-09-01T00:00:00Z'),
            lt: new Date('2026-10-01T00:00:00Z'),
          },
        }),
      }),
    );
  });

  it('leaves one side open when only one bound is set', async () => {
    prismaMock.categoryRule.findMany.mockResolvedValue([]);
    prismaMock.transaction.findMany.mockResolvedValue([]);

    await getCategorizeQueue('user-1', { from: '2026-09-01', to: null });

    expect(prismaMock.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ date: { gte: new Date('2026-09-01T00:00:00Z') } }),
      }),
    );
  });

  it('scopes the queue query to the requesting user', async () => {
    prismaMock.categoryRule.findMany.mockResolvedValue([]);
    prismaMock.transaction.findMany.mockResolvedValue([]);

    await getCategorizeQueue('user-2');

    expect(prismaMock.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-2' }),
      }),
    );
    expect(prismaMock.categoryRule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-2' }),
      }),
    );
  });
});

describe('getCategorizeProgress', () => {
  it('leaves transfers and card payments out of both numbers', async () => {
    prismaMock.transaction.count.mockResolvedValueOnce(20).mockResolvedValueOnce(6);

    expect(await getCategorizeProgress('user-1')).toEqual({ categorizedCount: 14, totalCount: 20 });

    for (const [args] of prismaMock.transaction.count.mock.calls) {
      expect(args.where).toMatchObject({ userId: 'user-1', isTransfer: false });
    }
  });
});

describe('getFrequentCategoryIds', () => {
  it('returns the most used categories of this user, most used first', async () => {
    prismaMock.transaction.groupBy.mockResolvedValue([
      { categoryId: 'groceries', _count: { categoryId: 9 } },
      { categoryId: 'dining', _count: { categoryId: 4 } },
    ]);

    expect(await getFrequentCategoryIds('user-1')).toEqual(['groceries', 'dining']);
    expect(prismaMock.transaction.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', categoryId: { not: null } },
        orderBy: { _count: { categoryId: 'desc' } },
        take: 4,
      }),
    );
  });

  it('returns nothing for a user who has categorized nothing', async () => {
    prismaMock.transaction.groupBy.mockResolvedValue([]);
    expect(await getFrequentCategoryIds('user-1')).toEqual([]);
  });
});
