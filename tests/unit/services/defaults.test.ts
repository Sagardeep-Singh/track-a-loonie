import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    category: { findMany: vi.fn(), createMany: vi.fn(), count: vi.fn() },
    categoryRule: { createMany: vi.fn() },
    account: { count: vi.fn() },
  },
}));

vi.mock('@/lib/db/prisma', () => ({ prisma: prismaMock }));

const { addStarterCategories, getSetupStatus, DEFAULT_CATEGORIES, DEFAULT_RULES } =
  await import('@/lib/services/defaults');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('addStarterCategories', () => {
  it('creates every starter category and its rules for a user with none', async () => {
    prismaMock.category.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(DEFAULT_CATEGORIES.map((name) => ({ id: `id-${name}`, name })));

    expect(await addStarterCategories('user-1')).toEqual({ created: DEFAULT_CATEGORIES.length });

    expect(prismaMock.category.createMany).toHaveBeenCalledWith({
      data: DEFAULT_CATEGORIES.map((name) => ({ userId: 'user-1', name, isDefault: true })),
      skipDuplicates: true,
    });
    const rules = prismaMock.categoryRule.createMany.mock.calls[0][0].data;
    const expectedRuleCount = Object.values(DEFAULT_RULES).reduce((n, r) => n + r.length, 0);
    expect(rules).toHaveLength(expectedRuleCount);
    expect(rules).toContainEqual({
      userId: 'user-1',
      categoryId: 'id-Groceries',
      matchText: 'grocery',
      priority: 0,
    });
  });

  it('skips names the user already has, ignoring case, and their rules', async () => {
    prismaMock.category.findMany
      .mockResolvedValueOnce([{ name: 'groceries' }, { name: 'Rent' }])
      .mockResolvedValueOnce([{ id: 'id-Dining', name: 'Dining' }]);

    await addStarterCategories('user-1');

    const created = prismaMock.category.createMany.mock.calls[0][0].data.map(
      (c: { name: string }) => c.name,
    );
    expect(created).not.toContain('Groceries');
    expect(created).not.toContain('Rent');
    expect(created).toContain('Dining');

    const rules = prismaMock.categoryRule.createMany.mock.calls[0][0].data;
    expect(rules.every((r: { categoryId: string }) => r.categoryId === 'id-Dining')).toBe(true);
  });

  it('does nothing when every starter category already exists', async () => {
    prismaMock.category.findMany.mockResolvedValueOnce(
      DEFAULT_CATEGORIES.map((name) => ({ name })),
    );

    expect(await addStarterCategories('user-1')).toEqual({ created: 0 });
    expect(prismaMock.category.createMany).not.toHaveBeenCalled();
    expect(prismaMock.categoryRule.createMany).not.toHaveBeenCalled();
  });
});

describe('getSetupStatus', () => {
  it('counts only accounts that take transactions', async () => {
    prismaMock.account.count.mockResolvedValue(0);
    prismaMock.category.count.mockResolvedValue(3);

    expect(await getSetupStatus('user-1')).toEqual({
      hasTransactionAccount: false,
      hasCategories: true,
    });
    expect(prismaMock.account.count).toHaveBeenCalledWith({
      where: { userId: 'user-1', tracksBalance: false },
    });
  });
});
