import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, addStarterCategories } = vi.hoisted(() => {
  const tx = {
    category: { findMany: vi.fn(), createMany: vi.fn() },
    budget: { createMany: vi.fn() },
  };
  return {
    prismaMock: { ...tx, $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)) },
    addStarterCategories: vi.fn(),
  };
});

vi.mock('@/lib/db/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/services/defaults', () => ({ addStarterCategories }));

const { createStarterPlan } = await import('@/lib/services/onboarding');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createStarterPlan', () => {
  it('adds the starter categories first, then budgets the ones it finds, ignoring case', async () => {
    prismaMock.category.findMany.mockResolvedValue([
      { id: 'g', name: 'Groceries' },
      { id: 'r', name: 'Rent' },
    ]);
    prismaMock.budget.createMany.mockResolvedValue({ count: 2 });

    const result = await createStarterPlan('user-1', {
      month: 202612,
      budgets: [
        { name: 'rent', limitAmount: 1500 },
        { name: 'Groceries', limitAmount: 400 },
      ],
    });

    expect(result).toEqual({ created: 2 });
    expect(addStarterCategories).toHaveBeenCalledWith('user-1');
    expect(prismaMock.category.createMany).not.toHaveBeenCalled();
    expect(prismaMock.budget.createMany).toHaveBeenCalledWith({
      data: [
        { userId: 'user-1', categoryId: 'r', month: 202612, limitAmount: 1500 },
        { userId: 'user-1', categoryId: 'g', month: 202612, limitAmount: 400 },
      ],
      skipDuplicates: true,
    });
  });

  it('creates a category the starter list does not have', async () => {
    prismaMock.category.findMany
      .mockResolvedValueOnce([{ id: 'r', name: 'Rent' }])
      .mockResolvedValueOnce([
        { id: 'r', name: 'Rent' },
        { id: 'i', name: 'Insurance' },
      ]);
    prismaMock.budget.createMany.mockResolvedValue({ count: 1 });

    await createStarterPlan('user-1', {
      month: 202612,
      budgets: [{ name: 'Insurance', limitAmount: 120 }],
    });

    expect(prismaMock.category.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'user-1', name: 'Insurance' }],
      skipDuplicates: true,
    });
    expect(prismaMock.budget.createMany.mock.calls[0][0].data[0].categoryId).toBe('i');
  });

  it('reads categories of the requesting user only', async () => {
    prismaMock.category.findMany.mockResolvedValue([{ id: 'r', name: 'Rent' }]);
    prismaMock.budget.createMany.mockResolvedValue({ count: 1 });

    await createStarterPlan('user-2', {
      month: 202612,
      budgets: [{ name: 'Rent', limitAmount: 10 }],
    });

    expect(prismaMock.category.findMany.mock.calls[0][0].where).toEqual({ userId: 'user-2' });
  });
});
