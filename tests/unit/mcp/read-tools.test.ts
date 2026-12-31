import { beforeEach, describe, expect, it, vi } from 'vitest';

const services = vi.hoisted(() => ({
  getTransactionsPage: vi.fn(),
  listBudgets: vi.fn(),
  getBudgetSettings: vi.fn(),
  getZbbMonth: vi.fn(),
  getSpendingTrends: vi.fn(),
  clampMonthToHistory: vi.fn(),
  getNetWorthHistory: vi.fn(),
  listAccounts: vi.fn(),
  listCategories: vi.fn(),
  getOverviewData: vi.fn(),
}));

vi.mock('@/lib/mcp/run-tool', () => ({
  runTool: (_caller: unknown, _tool: string, load: () => Promise<unknown>) => load(),
}));
vi.mock('@/lib/services/accountBalances', () => services);
vi.mock('@/lib/services/accounts', () => services);
vi.mock('@/lib/services/categories', () => services);
vi.mock('@/lib/services/overview', () => services);
vi.mock('@/lib/services/transactionsPage', () => services);
vi.mock('@/lib/services/budgets', () => services);
vi.mock('@/lib/services/zeroBased', () => services);
vi.mock('@/lib/services/trends', () => services);
vi.mock('@/lib/services/entitlements', () => services);

const { registerReadTools } = await import('@/lib/mcp/read-tools');
const { searchTransactionsInputSchema } = await import('@/lib/validators/mcp');

type Tool = { annotations: object; call: (input: unknown) => Promise<unknown> };
const tools = new Map<string, Tool>();
registerReadTools(
  {
    registerTool: (name: string, config: { annotations: object }, call: Tool['call']) =>
      tools.set(name, { annotations: config.annotations, call }),
  } as never,
  { userId: 'user-1', clientId: 'claude' },
);

beforeEach(() => {
  vi.clearAllMocks();
  services.clampMonthToHistory.mockImplementation((_userId: string, month: number) => month);
});

describe('read tools', () => {
  it('are all marked read-only', () => {
    expect(tools.size).toBe(7);
    for (const { annotations } of tools.values()) {
      expect(annotations).toMatchObject({ readOnlyHint: true });
    }
  });

  it('search_transactions passes every filter on and trims the rows', async () => {
    services.getTransactionsPage.mockResolvedValue({
      totalCount: 1,
      summary: { net: '-4.50' },
      nextCursor: 'next',
      rows: [
        {
          id: 't1',
          date: '2026-12-05T00:00:00.000Z',
          payee: 'Cafe',
          note: null,
          amount: '4.50',
          type: 'EXPENSE',
          isTransfer: false,
          categoryId: null,
          categoryName: null,
          accountId: 'a1',
          accountName: 'Chequing',
          importBatchId: 'b1',
        },
      ],
    });
    const input = searchTransactionsInputSchema.parse({
      from: '2026-12-01',
      amountMin: 2.5,
      uncategorizedOnly: true,
      cursor: 'here',
    });

    await expect(tools.get('search_transactions')!.call(input)).resolves.toEqual({
      totalCount: 1,
      summary: { net: '-4.50' },
      nextCursor: 'next',
      transactions: [
        {
          id: 't1',
          date: '2026-12-05',
          payee: 'Cafe',
          note: null,
          amount: '4.50',
          type: 'EXPENSE',
          isTransfer: false,
          category: null,
          account: { id: 'a1', name: 'Chequing' },
        },
      ],
    });
    expect(services.getTransactionsPage).toHaveBeenCalledWith('user-1', {
      filters: {
        from: '2026-12-01',
        to: null,
        accountIds: [],
        categoryIds: [],
        payee: '',
        type: null,
        amountMin: '2.5',
        amountMax: null,
        hideTransfers: false,
        uncategorizedOnly: true,
        pendingReimbursementsOnly: false,
      },
      mobileSearch: '',
      limit: 50,
      cursor: 'here',
    });
  });

  it('get_budgets follows the budgeting mode', async () => {
    services.getBudgetSettings.mockResolvedValue({ mode: 'LIMITS' });
    services.listBudgets.mockResolvedValue([
      {
        id: 'b',
        categoryId: 'c',
        categoryName: 'Food',
        month: 1,
        limitAmount: '9.00',
        spent: '1.00',
      },
    ]);
    await expect(tools.get('get_budgets')!.call({ month: 202612 })).resolves.toEqual({
      mode: 'monthly limits',
      month: 202612,
      budgets: [{ category: { id: 'c', name: 'Food' }, limit: '9.00', spent: '1.00' }],
    });

    services.getBudgetSettings.mockResolvedValue({ mode: 'ZERO_BASED', zbbStartMonth: 202612 });
    services.getZbbMonth.mockResolvedValue({
      month: 202612,
      readyToAssign: '5.00',
      categories: [
        {
          categoryId: 'c',
          categoryName: 'Food',
          carriedIn: '1.00',
          assigned: '2.00',
          activity: '-3.00',
          available: '0.00',
          target: null,
        },
      ],
    });
    await expect(tools.get('get_budgets')!.call({ month: 202612 })).resolves.toEqual({
      mode: 'zero-based',
      month: 202612,
      readyToAssign: '5.00',
      categories: [
        {
          category: { id: 'c', name: 'Food' },
          carriedIn: '1.00',
          assigned: '2.00',
          activity: '-3.00',
          available: '0.00',
          target: null,
        },
      ],
    });

    // before the switch, that month still had monthly limits
    await expect(tools.get('get_budgets')!.call({ month: 202611 })).resolves.toMatchObject({
      mode: 'monthly limits',
      month: 202611,
    });
  });

  it("get_month_overview leaves out limits that aren't the budget in zero-based mode", async () => {
    services.getOverviewData.mockResolvedValue({
      month: 202612,
      hero: {
        hasBudget: true,
        limit: '100.00',
        spent: '40.00',
        income: '500.00',
        expense: '60.00',
        saved: '20.00',
        net: '420.00',
      },
      expenseBreakdown: [
        { categoryId: 'c', categoryName: 'Food', categoryIds: ['c'], amount: '60.00', fraction: 1 },
      ],
      triage: { total: 7, rows: [] },
    });
    const overview = {
      month: 202612,
      income: '500.00',
      expense: '60.00',
      savedToGoals: '20.00',
      net: '420.00',
      budget: { limit: '100.00', spent: '40.00' },
      expenseByCategory: [{ category: 'Food', categoryIds: ['c'], amount: '60.00' }],
      uncategorizedAllTime: 7,
    };

    services.getBudgetSettings.mockResolvedValue({ mode: 'LIMITS', zbbStartMonth: null });
    await expect(tools.get('get_month_overview')!.call({})).resolves.toEqual(overview);

    services.getBudgetSettings.mockResolvedValue({ mode: 'ZERO_BASED', zbbStartMonth: 202612 });
    await expect(tools.get('get_month_overview')!.call({})).resolves.toEqual({
      ...overview,
      budget: null,
    });
  });

  it('list_accounts and list_categories return names, ids and balances', async () => {
    services.listAccounts.mockResolvedValue([
      {
        id: 'a',
        name: 'TFSA',
        type: 'TFSA',
        startingBalance: '1.00',
        balance: '9.00',
        balanceUpdatedAt: '2026-12-01T00:00:00.000Z',
        tracksBalance: true,
        transactionCount: 0,
        lastImportAt: null,
      },
    ]);
    services.listCategories.mockResolvedValue([{ id: 'c', name: 'Food', isDefault: true }]);

    await expect(tools.get('list_accounts')!.call({})).resolves.toEqual({
      accounts: [
        {
          id: 'a',
          name: 'TFSA',
          type: 'TFSA',
          balance: '9.00',
          balanceUpdatedAt: '2026-12-01',
          holdsTransactions: false,
          transactionCount: 0,
          lastImportAt: null,
        },
      ],
    });
    await expect(tools.get('list_categories')!.call({})).resolves.toEqual({
      categories: [{ id: 'c', name: 'Food' }],
    });
  });

  it('get_net_worth keeps months without data as null', async () => {
    services.getNetWorthHistory.mockResolvedValue({
      range: 6,
      points: [
        { month: 202611, label: 'Nov', balance: null },
        { month: 202612, label: 'Dec', balance: 12.5 },
      ],
      change: { amount: 2, percent: 10 },
    });
    await expect(tools.get('get_net_worth')!.call({ range: 6 })).resolves.toEqual({
      months: [
        { month: 202611, netWorth: null },
        { month: 202612, netWorth: '12.50' },
      ],
      change: { amount: '2.00', percent: 10 },
    });
  });

  it('get_trends names the categories in each month', async () => {
    services.getSpendingTrends.mockResolvedValue({
      months: [{ month: 202612, label: 'Dec', income: 100, expense: 12.5 }],
      categories: [{ categoryId: 'c', categoryName: 'Food', color: 'x' }],
      categoryBreakdown: [{ month: 202612, segments: [{ categoryId: 'c', amount: 12.5 }] }],
      headline: { currentTotal: '12.50', priorTotal: '0.00', pctChange: null },
      movers: [],
      uncategorizedCount: 0,
    });
    await expect(tools.get('get_trends')!.call({ range: 3 })).resolves.toMatchObject({
      totalSpent: '12.50',
      months: [
        {
          month: 202612,
          income: '100.00',
          expense: '12.50',
          byCategory: [{ category: 'Food', amount: '12.50' }],
        },
      ],
    });
  });
});
