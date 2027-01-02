import { monthOfDate, monthRange } from '@/lib/date';
import { prisma } from '@/lib/db/prisma';
import { monthToRange } from '@/lib/period-selection';
import { listBudgets } from '@/lib/services/budgets';
import { fromCents, listBudgetReimbursedAmounts, toCents } from '@/lib/services/reimbursements';
import {
  getBudgetSettings,
  getZbbMonth,
  listTransfersLeavingBudget,
} from '@/lib/services/zeroBased';
import { allocateSpread } from '@/lib/spread';
import type { TransactionFilters } from '@/lib/transactions/transaction-filters';

export type BudgetComparisonSpread = {
  transactionId: string;
  payee: string | null;
  date: string;
  months: number;
  /** the whole payment */
  amount: string;
  /** the share this month's budget counts */
  counted: string;
};

/** What Budgets counts as spent for one category and month, with every reason
 * it can differ from the ledger's own Out total. */
export type BudgetComparison = {
  spent: string;
  spreadPayments: BudgetComparisonSpread[];
  /** paid back in the same month and taken off spending; zero with the
   * expense-month setting, where the ledger's Out is already net */
  reimbursed: string;
  /** income in the category that doesn't lower spending */
  otherIncome: string;
  /** zero-based: moved to accounts outside the budget, counted as spending */
  transfersCounted: string;
  /** zero-based: paid from accounts outside the budget, not counted */
  outsideBudget: string;
};

/** The category and month a Transactions scope shares with one budget, or null
 * when another filter narrows the list and the totals aren't comparable. */
export const comparableBudget = (
  filters: TransactionFilters,
): { categoryId: string; month: number } | null => {
  if (!filters.from || !filters.to || filters.categoryIds.length !== 1) return null;
  if (
    filters.type === 'INCOME' ||
    filters.accountIds.length > 0 ||
    filters.payee.trim() !== '' ||
    filters.amountMin ||
    filters.amountMax ||
    filters.uncategorizedOnly ||
    filters.pendingReimbursementsOnly
  ) {
    return null;
  }
  const month = Number(filters.from.slice(0, 7).replace('-', ''));
  const range = monthToRange(month);
  return range.from === filters.from && range.to === filters.to
    ? { categoryId: filters.categoryIds[0], month }
    : null;
};

/** Payments with a share in `month`, or paid in it with every share elsewhere. */
const listSpreadPayments = async (
  userId: string,
  categoryId: string,
  month: number,
  zeroBased: { accountIds: string[]; startMonth: number } | null,
): Promise<BudgetComparisonSpread[]> => {
  const { start, end } = monthRange(month);
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      categoryId,
      type: 'EXPENSE',
      isTransfer: false,
      spreadMonths: { not: null },
      ...(zeroBased
        ? {
            accountId: { in: zeroBased.accountIds },
            date: { gte: monthRange(zeroBased.startMonth).start },
          }
        : {
            OR: [
              { spreadStartMonth: { lte: month }, spreadEndMonth: { gte: month } },
              { date: { gte: start, lt: end } },
            ],
          }),
    },
    select: {
      id: true,
      payee: true,
      date: true,
      amount: true,
      spreadStartMonth: true,
      spreadMonths: true,
    },
    orderBy: { date: 'asc' },
  });
  return rows.flatMap((t) => {
    if (t.spreadStartMonth == null || t.spreadMonths == null) return [];
    const counted = allocateSpread(toCents(t.amount), t.spreadStartMonth, t.spreadMonths)
      // zero-based puts shares from before its start month in the start month
      .filter((s) => Math.max(s.month, zeroBased?.startMonth ?? 0) === month)
      .reduce((sum, s) => sum + s.cents, 0);
    if (counted === 0 && monthOfDate(t.date) !== month) return [];
    return [
      {
        transactionId: t.id,
        payee: t.payee,
        date: t.date.toISOString(),
        months: t.spreadMonths,
        amount: fromCents(toCents(t.amount)),
        counted: fromCents(counted),
      },
    ];
  });
};

const sumAmounts = (rows: { amount: unknown }[]): string =>
  fromCents(rows.reduce((total, r) => total + toCents(r.amount), 0));

/** Category income minus the part that already counted as a reimbursement. */
const otherIncome = async (
  userId: string,
  categoryId: string,
  month: number,
  inExpenseMonth: boolean,
): Promise<string> => {
  const { start, end } = monthRange(month);
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      categoryId,
      type: 'INCOME',
      isTransfer: false,
      date: { gte: start, lt: end },
    },
    select: {
      amount: true,
      reimbursementIncomeLinks: { select: { amount: true, expense: { select: { date: true } } } },
    },
  });
  const cents = rows.reduce((total, t) => {
    const linked = t.reimbursementIncomeLinks
      .filter((l) => inExpenseMonth || monthOfDate(l.expense.date) === month)
      .reduce((sum, l) => sum + toCents(l.amount), 0);
    return total + Math.max(0, toCents(t.amount) - linked);
  }, 0);
  return fromCents(cents);
};

/**
 * Transactions is a cash ledger and Budgets isn't, so the same category and
 * month can show two totals. `spent` is read from the Budgets screen's own
 * services so the two can't drift. Null when Budgets shows no such figure.
 */
export const getBudgetComparison = async (
  userId: string,
  categoryId: string,
  month: number,
): Promise<BudgetComparison | null> => {
  const settings = await getBudgetSettings(userId);
  const { start, end } = monthRange(month);
  const inExpenseMonth = settings.reimbursementsInExpenseMonth;
  const listReimbursed = async (): Promise<{ expenseTransactionId: string; amount: string }[]> =>
    inExpenseMonth
      ? []
      : (await listBudgetReimbursedAmounts(userId, start, end)).filter(
          (r) => r.categoryId === categoryId,
        );

  if (settings.mode !== 'ZERO_BASED' || settings.zbbStartMonth === null) {
    const [budgets, spreadPayments, reimbursed, income] = await Promise.all([
      listBudgets(userId, month),
      listSpreadPayments(userId, categoryId, month, null),
      listReimbursed(),
      otherIncome(userId, categoryId, month, inExpenseMonth),
    ]);
    const budget = budgets.find((b) => b.categoryId === categoryId);
    if (!budget) return null;
    return {
      spent: budget.spent,
      spreadPayments,
      reimbursed: sumAmounts(reimbursed),
      otherIncome: income,
      transfersCounted: '0.00',
      outsideBudget: '0.00',
    };
  }

  const startMonth = settings.zbbStartMonth;
  if (month < startMonth) return null;
  const accounts = await prisma.account.findMany({
    where: { userId, onBudget: true },
    select: { id: true },
  });
  const accountIds = accounts.map((a) => a.id);
  const [zbbMonth, spreadPayments, reimbursed, income, expenses] = await Promise.all([
    getZbbMonth(userId, month),
    listSpreadPayments(userId, categoryId, month, { accountIds, startMonth }),
    listReimbursed(),
    otherIncome(userId, categoryId, month, inExpenseMonth),
    prisma.transaction.findMany({
      where: { userId, categoryId, type: 'EXPENSE', date: { gte: start, lt: end } },
      select: { id: true, accountId: true, amount: true, isTransfer: true, transferMatchId: true },
    }),
  ]);
  const category = zbbMonth.categories.find((c) => c.categoryId === categoryId);
  if (!category) return null;

  const onBudget = new Set(accountIds);
  const leavingIds = await listTransfersLeavingBudget(userId, accountIds, expenses);
  const outsideBudget = expenses.filter((t) => !t.isTransfer && !onBudget.has(t.accountId));
  const outsideIds = new Set(outsideBudget.map((t) => t.id));
  return {
    spent: category.activity,
    spreadPayments,
    reimbursed: sumAmounts(reimbursed.filter((r) => !outsideIds.has(r.expenseTransactionId))),
    otherIncome: income,
    transfersCounted: sumAmounts(
      expenses.filter(
        (t) =>
          t.isTransfer &&
          t.transferMatchId !== null &&
          onBudget.has(t.accountId) &&
          leavingIds.has(t.transferMatchId),
      ),
    ),
    outsideBudget: sumAmounts(outsideBudget),
  };
};
