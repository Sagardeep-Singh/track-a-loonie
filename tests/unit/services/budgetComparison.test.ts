import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TRANSACTION_FILTERS } from '@/lib/transactions/transaction-filters';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    account: { findMany: vi.fn() },
    transaction: { findMany: vi.fn() },
    reimbursementLink: { findMany: vi.fn() },
    userBudgetSettings: { findUnique: vi.fn() },
  },
}));
const { listBudgets, getBudgetSettings, getZbbMonth, listTransfersLeavingBudget } = vi.hoisted(
  () => ({
    listBudgets: vi.fn(),
    getBudgetSettings: vi.fn(),
    getZbbMonth: vi.fn(),
    listTransfersLeavingBudget: vi.fn(),
  }),
);

vi.mock('@/lib/db/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/services/budgets', () => ({ listBudgets }));
vi.mock('@/lib/services/zeroBased', () => ({
  getBudgetSettings,
  getZbbMonth,
  listTransfersLeavingBudget,
}));

const { comparableBudget, getBudgetComparison } = await import('@/lib/services/budgetComparison');

type Where = { type?: string; spreadMonths?: unknown };

const mockRows = (rows: { spread?: unknown[]; income?: unknown[]; expenses?: unknown[] }): void => {
  prismaMock.transaction.findMany.mockImplementation(async ({ where }: { where: Where }) => {
    if (where.spreadMonths) return rows.spread ?? [];
    if (where.type === 'INCOME') return rows.income ?? [];
    return rows.expenses ?? [];
  });
};

const march = { from: '2026-03-01', to: '2026-03-31', categoryIds: ['tax'] };

beforeEach(() => {
  vi.clearAllMocks();
  mockRows({});
  prismaMock.reimbursementLink.findMany.mockResolvedValue([]);
  prismaMock.userBudgetSettings.findUnique.mockResolvedValue(null);
  getBudgetSettings.mockResolvedValue({
    mode: 'LIMITS',
    zbbStartMonth: null,
    reimbursementsInExpenseMonth: false,
  });
});

describe('comparableBudget', () => {
  it('matches one category over one whole month', () => {
    expect(comparableBudget({ ...DEFAULT_TRANSACTION_FILTERS, ...march })).toEqual({
      categoryId: 'tax',
      month: 202603,
    });
  });

  it.each([
    ['no dates', { from: null, to: null }],
    ['part of a month', { to: '2026-03-30' }],
    ['two months', { to: '2026-04-30' }],
    ['two categories', { categoryIds: ['tax', 'food'] }],
    ['no category', { categoryIds: [] }],
    ['an account', { accountIds: ['chq'] }],
    ['a payee', { payee: 'city' }],
    ['income only', { type: 'INCOME' as const }],
    ['an amount', { amountMin: '5' }],
  ])('ignores a scope with %s', (_name, filters) => {
    expect(comparableBudget({ ...DEFAULT_TRANSACTION_FILTERS, ...march, ...filters })).toBeNull();
  });
});

describe('getBudgetComparison with spending limits', () => {
  it('is null when the category has no limit', async () => {
    listBudgets.mockResolvedValue([{ categoryId: 'food', spent: '5.00' }]);
    expect(await getBudgetComparison('user-1', 'tax', 202603)).toBeNull();
  });

  it('reports spread shares, same-month reimbursements and other income', async () => {
    listBudgets.mockResolvedValue([{ categoryId: 'tax', spent: '310.00' }]);
    mockRows({
      spread: [
        {
          id: 'bill',
          payee: 'City',
          date: new Date('2026-06-15'),
          amount: 3600,
          spreadStartMonth: 202601,
          spreadMonths: 12,
        },
        {
          id: 'paid-now-counts-later',
          payee: 'Insurer',
          date: new Date('2026-03-02'),
          amount: 100,
          spreadStartMonth: 202604,
          spreadMonths: 2,
        },
      ],
      income: [
        {
          amount: 50,
          reimbursementIncomeLinks: [{ amount: 40, expense: { date: new Date('2026-03-05') } }],
        },
        {
          amount: 20,
          reimbursementIncomeLinks: [{ amount: 20, expense: { date: new Date('2026-02-05') } }],
        },
      ],
    });
    prismaMock.reimbursementLink.findMany.mockResolvedValue(
      ['tax', 'food'].map((categoryId) => ({
        amount: 40,
        expenseTransactionId: categoryId,
        expense: { categoryId, date: new Date('2026-03-05'), amount: 50 },
        income: { date: new Date('2026-03-20') },
      })),
    );

    const result = await getBudgetComparison('user-1', 'tax', 202603);

    expect(result).toMatchObject({
      spent: '310.00',
      reimbursed: '40.00',
      otherIncome: '30.00',
      transfersCounted: '0.00',
      outsideBudget: '0.00',
    });
    expect(result?.spreadPayments.map((p) => [p.transactionId, p.amount, p.counted])).toEqual([
      ['bill', '3600.00', '300.00'],
      ['paid-now-counts-later', '100.00', '0.00'],
    ]);
  });
});

describe('getBudgetComparison with zero-based budgeting', () => {
  beforeEach(() => {
    getBudgetSettings.mockResolvedValue({
      mode: 'ZERO_BASED',
      zbbStartMonth: 202603,
      reimbursementsInExpenseMonth: false,
    });
    prismaMock.account.findMany.mockResolvedValue([{ id: 'chq' }]);
    getZbbMonth.mockResolvedValue({ categories: [{ categoryId: 'tax', activity: '500.00' }] });
  });

  it('is null before zero-based budgeting started', async () => {
    expect(await getBudgetComparison('user-1', 'tax', 202602)).toBeNull();
  });

  it('separates transfers out of the budget from spending outside it', async () => {
    const row = { isTransfer: false, transferMatchId: null };
    mockRows({
      expenses: [
        { id: 'a', accountId: 'chq', amount: 500, isTransfer: true, transferMatchId: 'savings' },
        { id: 'b', accountId: 'chq', amount: 70, isTransfer: true, transferMatchId: 'card' },
        { id: 'c', accountId: 'rrsp', amount: 25, ...row },
      ],
    });
    listTransfersLeavingBudget.mockResolvedValue(new Set(['savings']));

    expect(await getBudgetComparison('user-1', 'tax', 202603)).toMatchObject({
      spent: '500.00',
      transfersCounted: '500.00',
      outsideBudget: '25.00',
    });
  });

  it('counts shares from before the start month in the start month', async () => {
    listTransfersLeavingBudget.mockResolvedValue(new Set());
    mockRows({
      spread: [
        {
          id: 'bill',
          payee: null,
          date: new Date('2026-03-15'),
          amount: 1200,
          spreadStartMonth: 202601,
          spreadMonths: 12,
        },
      ],
    });

    const result = await getBudgetComparison('user-1', 'tax', 202603);

    expect(result?.spreadPayments[0].counted).toBe('300.00');
  });
});
