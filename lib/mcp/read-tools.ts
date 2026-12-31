import type { McpServer } from '@modelcontextprotocol/server';
import { currentMonthNumber } from '@/lib/format';
import { runTool, type ToolCaller } from '@/lib/mcp/run-tool';
import { getNetWorthHistory } from '@/lib/services/accountBalances';
import { listAccounts } from '@/lib/services/accounts';
import { listBudgets } from '@/lib/services/budgets';
import { listCategories } from '@/lib/services/categories';
import { clampMonthToHistory } from '@/lib/services/entitlements';
import { getOverviewData } from '@/lib/services/overview';
import { getTransactionsPage } from '@/lib/services/transactionsPage';
import { getSpendingTrends } from '@/lib/services/trends';
import { getBudgetSettings, getZbbMonth } from '@/lib/services/zeroBased';
import {
  monthInputSchema,
  netWorthInputSchema,
  noInputSchema,
  searchTransactionsInputSchema,
  trendsInputSchema,
  type SearchTransactionsInput,
} from '@/lib/validators/mcp';

/**
 * Tools that only read. Each one calls the service behind the matching screen
 * and drops what only that screen needs, so Claude's numbers match the app's.
 */

const money = (value: number): string => value.toFixed(2);
const day = (iso: string): string => iso.slice(0, 10);

const accounts = async (userId: string): Promise<unknown> => ({
  accounts: (await listAccounts(userId)).map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    balance: a.balance,
    balanceUpdatedAt: a.balanceUpdatedAt && day(a.balanceUpdatedAt),
    holdsTransactions: !a.tracksBalance,
    transactionCount: a.transactionCount,
    lastImportAt: a.lastImportAt && day(a.lastImportAt),
  })),
});

const categories = async (userId: string): Promise<unknown> => ({
  categories: (await listCategories(userId)).map(({ id, name }) => ({ id, name })),
});

const transactions = async (userId: string, input: SearchTransactionsInput): Promise<unknown> => {
  const { limit, cursor, ...filters } = input;
  const page = await getTransactionsPage(userId, {
    filters: {
      ...filters,
      from: filters.from ?? null,
      to: filters.to ?? null,
      type: filters.type ?? null,
      amountMin: filters.amountMin?.toString() ?? null,
      amountMax: filters.amountMax?.toString() ?? null,
      pendingReimbursementsOnly: false,
    },
    mobileSearch: '',
    limit,
    cursor,
  });
  return {
    totalCount: page.totalCount,
    summary: page.summary,
    nextCursor: page.nextCursor,
    transactions: page.rows.map((t) => ({
      id: t.id,
      date: day(t.date),
      payee: t.payee,
      note: t.note,
      amount: t.amount,
      type: t.type,
      isTransfer: t.isTransfer,
      category: t.categoryId && { id: t.categoryId, name: t.categoryName },
      account: { id: t.accountId, name: t.accountName },
    })),
  };
};

/** Months from the switch to zero-based on use it; earlier ones had monthly limits. */
const usesZeroBased = async (userId: string, month: number): Promise<boolean> => {
  const { mode, zbbStartMonth } = await getBudgetSettings(userId);
  return mode === 'ZERO_BASED' && zbbStartMonth !== null && month >= zbbStartMonth;
};

const monthOverview = async (userId: string, month?: number): Promise<unknown> => {
  const data = await getOverviewData(userId, { month });
  // in a zero-based month these limits are only targets; get_budgets has the budget
  const hasLimits = data.hero.hasBudget && !(await usesZeroBased(userId, data.month));
  return {
    month: data.month,
    income: data.hero.income,
    expense: data.hero.expense,
    savedToGoals: data.hero.saved,
    net: data.hero.net,
    budget: hasLimits ? { limit: data.hero.limit, spent: data.hero.spent } : null,
    expenseByCategory: data.expenseBreakdown.map((slice) => ({
      category: slice.categoryName,
      categoryIds: slice.categoryIds,
      amount: slice.amount,
    })),
    uncategorizedAllTime: data.triage.total,
  };
};

const trends = async (
  userId: string,
  input: { month?: number; range: 3 | 6 | 12 },
): Promise<unknown> => {
  const data = await getSpendingTrends(userId, input);
  const names = new Map(data.categories.map((c) => [c.categoryId, c.categoryName]));
  return {
    totalSpent: data.headline.currentTotal,
    previousPeriodSpent: data.headline.priorTotal,
    percentChange: data.headline.pctChange,
    months: data.months.map((m, i) => ({
      month: m.month,
      income: money(m.income),
      expense: money(m.expense),
      byCategory: data.categoryBreakdown[i].segments.map((s) => ({
        category: names.get(s.categoryId),
        amount: money(s.amount),
      })),
    })),
    biggestChanges: data.movers.map((m) => ({
      category: { id: m.categoryId, name: m.categoryName },
      current: money(m.current),
      previous: money(m.prior),
      change: money(m.amount),
    })),
    uncategorizedCount: data.uncategorizedCount,
  };
};

const budgets = async (userId: string, requestedMonth?: number): Promise<unknown> => {
  const month = await clampMonthToHistory(userId, requestedMonth ?? currentMonthNumber());
  if (await usesZeroBased(userId, month)) {
    const data = await getZbbMonth(userId, month);
    return {
      mode: 'zero-based',
      month: data.month,
      readyToAssign: data.readyToAssign,
      categories: data.categories.map((c) => ({
        category: { id: c.categoryId, name: c.categoryName },
        carriedIn: c.carriedIn,
        assigned: c.assigned,
        activity: c.activity,
        available: c.available,
        target: c.target,
      })),
    };
  }
  return {
    mode: 'monthly limits',
    month,
    budgets: (await listBudgets(userId, month)).map((b) => ({
      category: { id: b.categoryId, name: b.categoryName },
      limit: b.limitAmount,
      spent: b.spent,
    })),
  };
};

const netWorth = async (userId: string, range: 6 | 12 | 24): Promise<unknown> => {
  const data = await getNetWorthHistory(userId, range);
  return {
    months: data.points.map((p) => ({
      month: p.month,
      netWorth: p.balance === null ? null : money(p.balance),
    })),
    change: data.change && { amount: money(data.change.amount), percent: data.change.percent },
  };
};

export const registerReadTools = (server: McpServer, caller: ToolCaller): void => {
  const { userId } = caller;
  const annotations = { readOnlyHint: true, openWorldHint: false };

  server.registerTool(
    'list_accounts',
    {
      title: 'List accounts',
      description: "The user's bank, card and investment accounts with their current balances.",
      inputSchema: noInputSchema,
      annotations,
    },
    () => runTool(caller, 'list_accounts', () => accounts(userId)),
  );

  server.registerTool(
    'list_categories',
    {
      title: 'List categories',
      description: 'The categories transactions and budgets are sorted into.',
      inputSchema: noInputSchema,
      annotations,
    },
    () => runTool(caller, 'list_categories', () => categories(userId)),
  );

  server.registerTool(
    'search_transactions',
    {
      title: 'Search transactions',
      description:
        'Transactions matching the filters, newest first, with a count and totals covering every match, not only this page.',
      inputSchema: searchTransactionsInputSchema,
      annotations,
    },
    (input) => runTool(caller, 'search_transactions', () => transactions(userId, input)),
  );

  server.registerTool(
    'get_month_overview',
    {
      title: 'Get month overview',
      description:
        "One month's income, spending, savings and budget use, with spending split by category. Transfers between accounts aren't counted. uncategorizedAllTime counts every month, not only this one.",
      inputSchema: monthInputSchema,
      annotations,
    },
    ({ month }) => runTool(caller, 'get_month_overview', () => monthOverview(userId, month)),
  );

  server.registerTool(
    'get_trends',
    {
      title: 'Get spending trends',
      description:
        'Income and spending by month over 3, 6 or 12 months, compared with the same length of time before, and the categories that changed most.',
      inputSchema: trendsInputSchema,
      annotations,
    },
    (input) => runTool(caller, 'get_trends', () => trends(userId, input)),
  );

  server.registerTool(
    'get_budgets',
    {
      title: 'Get budgets',
      description:
        "One month's budget for each category and how much of it is used. The shape depends on whether the user budgets with monthly limits or zero-based.",
      inputSchema: monthInputSchema,
      annotations,
    },
    ({ month }) => runTool(caller, 'get_budgets', () => budgets(userId, month)),
  );

  server.registerTool(
    'get_net_worth',
    {
      title: 'Get net worth',
      description: 'Net worth across all accounts at the end of each month.',
      inputSchema: netWorthInputSchema,
      annotations,
    },
    ({ range }) => runTool(caller, 'get_net_worth', () => netWorth(userId, range)),
  );
};
