import {
  computeZbbMonth,
  READY_TO_ASSIGN,
  targetTopUps,
  type ZbbCell,
} from '@/lib/budgets/zero-based-math';
import {
  buildZbbInsights,
  type AllocationSlice,
  type CategoryHealth,
  type Suggestion,
} from '@/lib/budgets/zero-based-insights';
import { daysInMonth, monthOfDate, monthRange, shiftMonth, todayIn } from '@/lib/date';
import { prisma } from '@/lib/db/prisma';
import { currentMonthNumber, formatMoney } from '@/lib/format';
import { getEffectiveLimits } from '@/lib/services/budgets';
import { ServiceValidationError } from '@/lib/services/common';
import { getGoalEffects, getGoalTargets } from '@/lib/services/savingsGoals';
import { fromCents, listBudgetReimbursedAmounts, toCents } from '@/lib/services/reimbursements';
import { allocateSpread } from '@/lib/spread';
import type {
  BudgetModeInput,
  MoveMoneyInput,
  ReimbursementAttributionInput,
  SetAssignmentInput,
} from '@/lib/validators/zero-based';

export type BudgetMode = 'LIMITS' | 'ZERO_BASED';

export type FrontendBudgetSettings = {
  mode: BudgetMode;
  zbbStartMonth: number | null;
  /** false (default): a reimbursement is income in the month it arrives and
   * the expense stays in full; true: it nets out of the expense's month */
  reimbursementsInExpenseMonth: boolean;
};

type BudgetSettingsRow = {
  mode: BudgetMode;
  zbbStartMonth: number | null;
  reimbursementsInExpenseMonth: boolean;
} | null;

const toFrontendSettings = (row: BudgetSettingsRow): FrontendBudgetSettings => ({
  mode: row?.mode ?? 'LIMITS',
  zbbStartMonth: row?.zbbStartMonth ?? null,
  reimbursementsInExpenseMonth: row?.reimbursementsInExpenseMonth ?? false,
});

export type FrontendZbbCategory = {
  categoryId: string;
  categoryName: string;
  /** available(c, month - 1) */
  carriedIn: string;
  assigned: string;
  activity: string;
  available: string;
  /** effective spending limit for this month, reused as the top-up target */
  target: string | null;
  /** the Budget row behind `target` and the month it was set in, so the
   * screen can patch it in place or fork a new value from this month */
  targetBudgetId: string | null;
  targetMonth: number | null;
  /** set when the category has a savings goal; `target` is then this month's
   * need, and the target can't be edited as a spending limit */
  goal: { goalId: string; targetAmount: string; targetMonth: number } | null;
};

export type FrontendZbbMonth = {
  month: number;
  startMonth: number;
  /** global, not per month: on-budget balances minus everything committed */
  readyToAssign: string;
  uncategorizedOnBudget: { count: number; total: string };
  categories: FrontendZbbCategory[];
};

/** how far ahead money can be assigned — enough to live a month or more ahead
 * without letting a typo'd year park money a decade out */
const MAX_MONTHS_AHEAD = 12;

// far end of every "from the start month onward" range; transactions can be
// future-dated, so the current month isn't a safe upper bound
const OPEN_END = monthRange(299912).end;

export const getBudgetSettings = async (userId: string): Promise<FrontendBudgetSettings> => {
  const row = await prisma.userBudgetSettings.findUnique({ where: { userId } });
  return toFrontendSettings(row);
};

/**
 * Switches the user's budgeting mode. Enabling zero-based for the first time
 * pins the start month to the current month; switching back to LIMITS keeps
 * it, so re-enabling resumes with every assignment intact.
 */
export const setBudgetMode = async (
  userId: string,
  input: BudgetModeInput,
): Promise<FrontendBudgetSettings> => {
  const existing = await prisma.userBudgetSettings.findUnique({ where: { userId } });
  const zbbStartMonth =
    existing?.zbbStartMonth ?? (input.mode === 'ZERO_BASED' ? currentMonthNumber() : null);
  const row = await prisma.userBudgetSettings.upsert({
    where: { userId },
    create: { userId, mode: input.mode, zbbStartMonth },
    update: { mode: input.mode, zbbStartMonth },
  });
  return toFrontendSettings(row);
};

/** Picks which month a reimbursement lowers spending in: the month its money
 * arrives (default) or the month of the expense it pays back. */
export const setReimbursementAttribution = async (
  userId: string,
  input: ReimbursementAttributionInput,
): Promise<FrontendBudgetSettings> => {
  const row = await prisma.userBudgetSettings.upsert({
    where: { userId },
    create: { userId, reimbursementsInExpenseMonth: input.reimbursementsInExpenseMonth },
    update: { reimbursementsInExpenseMonth: input.reimbursementsInExpenseMonth },
  });
  return toFrontendSettings(row);
};

const requireZeroBased = async (userId: string): Promise<number> => {
  const settings = await getBudgetSettings(userId);
  if (settings.mode !== 'ZERO_BASED' || settings.zbbStartMonth === null) {
    throw new ServiceValidationError('Zero-based budgeting is not enabled');
  }
  return settings.zbbStartMonth;
};

const assertWritableMonth = (month: number, startMonth: number): void => {
  if (month < startMonth) {
    throw new ServiceValidationError('That month is before zero-based budgeting started');
  }
  if (month > shiftMonth(currentMonthNumber(), MAX_MONTHS_AHEAD)) {
    throw new ServiceValidationError(
      `Money can be assigned at most ${MAX_MONTHS_AHEAD} months ahead`,
    );
  }
};

const assertOwnCategories = async (userId: string, categoryIds: string[]): Promise<void> => {
  const count = await prisma.category.count({ where: { userId, id: { in: categoryIds } } });
  if (count !== new Set(categoryIds).size) {
    throw new ServiceValidationError('Category not found');
  }
};

/** on-budget balance (starting balances plus signed transactions, all time) */
const onBudgetBalanceCents = async (userId: string, accountIds: string[]): Promise<number> => {
  if (accountIds.length === 0) return 0;
  const [accounts, sums] = await Promise.all([
    prisma.account.findMany({
      where: { userId, id: { in: accountIds } },
      select: { startingBalance: true },
    }),
    prisma.transaction.groupBy({
      by: ['type'],
      where: { userId, accountId: { in: accountIds } },
      _sum: { amount: true },
    }),
  ]);
  const starting = accounts.reduce((sum, a) => sum + toCents(a.startingBalance), 0);
  return sums.reduce((sum, row) => {
    const cents = toCents(row._sum.amount ?? 0);
    return sum + (row.type === 'INCOME' ? cents : -cents);
  }, starting);
};

/**
 * Match ids of the given transfer legs whose other side sits outside the
 * budget: that money left the budget, so it counts as spending.
 */
export const listTransfersLeavingBudget = async (
  userId: string,
  accountIds: string[],
  legs: { isTransfer: boolean; transferMatchId: string | null }[],
): Promise<Set<string | null>> => {
  const matchIds = [
    ...new Set(legs.flatMap((t) => (t.isTransfer && t.transferMatchId ? [t.transferMatchId] : []))),
  ];
  if (matchIds.length === 0) return new Set();
  const counterparts = await prisma.transaction.findMany({
    where: { userId, transferMatchId: { in: matchIds }, accountId: { notIn: accountIds } },
    select: { transferMatchId: true },
  });
  return new Set(counterparts.map((t) => t.transferMatchId));
};

/**
 * Category activity from the start month on: categorized EXPENSEs on on-budget
 * accounts, net of reimbursements the same way as `listBudgets`. A transfer leg counts only when its counterpart sits on an
 * off-budget account — money leaving the budget for savings is spending from
 * the budget's point of view; a card payment between two on-budget accounts
 * isn't. A spread expense counts through its monthly shares, like everywhere
 * else in reporting. Every share is emitted, future ones included, so the
 * category totals still sum to the full payment and Ready to Assign (derived
 * from real balances) stays balanced; only the month each share shows in
 * moves. A share before the start month lands in the start month.
 */
const categoryActivity = async (
  userId: string,
  accountIds: string[],
  startMonth: number,
): Promise<ZbbCell[]> => {
  if (accountIds.length === 0) return [];
  const start = monthRange(startMonth).start;
  const expenses = await prisma.transaction.findMany({
    where: {
      userId,
      accountId: { in: accountIds },
      type: 'EXPENSE',
      categoryId: { not: null },
      date: { gte: start },
    },
    select: {
      id: true,
      categoryId: true,
      amount: true,
      date: true,
      isTransfer: true,
      transferMatchId: true,
      spreadStartMonth: true,
      spreadMonths: true,
    },
  });

  const [leavingIds, reimbursed] = await Promise.all([
    listTransfersLeavingBudget(userId, accountIds, expenses),
    listBudgetReimbursedAmounts(userId, start, OPEN_END),
  ]);

  const cells: ZbbCell[] = [];
  const onBudgetExpenseIds = new Set<string>();
  for (const t of expenses) {
    if (t.isTransfer && !(t.transferMatchId && leavingIds.has(t.transferMatchId))) continue;
    if (!t.isTransfer) onBudgetExpenseIds.add(t.id);
    const categoryId = t.categoryId as string;
    if (!t.isTransfer && t.spreadStartMonth != null && t.spreadMonths != null) {
      for (const share of allocateSpread(toCents(t.amount), t.spreadStartMonth, t.spreadMonths)) {
        cells.push({ categoryId, month: Math.max(share.month, startMonth), cents: share.cents });
      }
      continue;
    }
    cells.push({ categoryId, month: monthOfDate(t.date), cents: toCents(t.amount) });
  }
  for (const r of reimbursed) {
    if (!r.categoryId || !onBudgetExpenseIds.has(r.expenseTransactionId)) continue;
    cells.push({
      categoryId: r.categoryId,
      month: monthOfDate(new Date(r.expenseDate)),
      cents: -toCents(r.amount),
    });
  }
  return cells;
};

const uncategorizedSummary = async (
  userId: string,
  accountIds: string[],
  startMonth: number,
): Promise<{ count: number; total: string }> => {
  if (accountIds.length === 0) return { count: 0, total: '0.00' };
  const result = await prisma.transaction.aggregate({
    where: {
      userId,
      accountId: { in: accountIds },
      type: 'EXPENSE',
      isTransfer: false,
      categoryId: null,
      date: { gte: monthRange(startMonth).start },
    },
    _count: { _all: true },
    _sum: { amount: true },
  });
  return { count: result._count._all, total: fromCents(toCents(result._sum.amount ?? 0)) };
};

/**
 * The zero-based view of one month: Ready to Assign plus carried-in, assigned,
 * activity and available per category. Months before the start month come
 * back with empty numbers; the page shows them as not started.
 */
export const getZbbMonth = async (userId: string, month: number): Promise<FrontendZbbMonth> => {
  const startMonth = await requireZeroBased(userId);
  const accounts = await prisma.account.findMany({
    where: { userId, onBudget: true },
    select: { id: true },
  });
  const accountIds = accounts.map((a) => a.id);

  const [categories, assignmentRows, activity, balanceCents, uncategorized, limits, goals] =
    await Promise.all([
      prisma.category.findMany({
        where: { userId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.categoryAssignment.findMany({
        where: { userId, month: { gte: startMonth } },
        select: { categoryId: true, month: true, amount: true },
      }),
      categoryActivity(userId, accountIds, startMonth),
      onBudgetBalanceCents(userId, accountIds),
      uncategorizedSummary(userId, accountIds, startMonth),
      getEffectiveLimits(userId, month),
      getGoalTargets(userId, month),
    ]);

  const result = computeZbbMonth({
    month,
    categoryIds: categories.map((c) => c.id),
    assignments: assignmentRows.map((a) => ({
      categoryId: a.categoryId,
      month: a.month,
      cents: toCents(a.amount),
    })),
    activity,
    onBudgetBalanceCents: balanceCents,
  });
  const nameById = new Map(categories.map((c) => [c.id, c.name]));

  return {
    month,
    startMonth,
    readyToAssign: fromCents(result.readyToAssignCents),
    uncategorizedOnBudget: uncategorized,
    categories: result.categories.map((c) => {
      const goal = goals.get(c.categoryId);
      if (goal) {
        return {
          categoryId: c.categoryId,
          categoryName: nameById.get(c.categoryId) ?? '',
          carriedIn: fromCents(c.carriedInCents),
          assigned: fromCents(c.assignedCents),
          activity: fromCents(c.activityCents),
          available: fromCents(c.availableCents),
          target: fromCents(goal.needCents),
          targetBudgetId: null,
          targetMonth: null,
          goal: {
            goalId: goal.goalId,
            targetAmount: goal.targetAmount,
            targetMonth: goal.targetMonth,
          },
        };
      }
      const limit = limits.get(c.categoryId);
      return {
        categoryId: c.categoryId,
        categoryName: nameById.get(c.categoryId) ?? '',
        carriedIn: fromCents(c.carriedInCents),
        assigned: fromCents(c.assignedCents),
        activity: fromCents(c.activityCents),
        available: fromCents(c.availableCents),
        target: limit ? limit.limitAmount.toFixed(2) : null,
        targetBudgetId: limit?.budgetId ?? null,
        targetMonth: limit?.month ?? null,
        goal: null,
      };
    }),
  };
};

type AssignmentClient = Pick<typeof prisma, 'categoryAssignment'>;

/** write one cell's absolute amount; zero removes the row so empty cells stay empty */
const writeCell = async (
  db: AssignmentClient,
  userId: string,
  categoryId: string,
  month: number,
  cents: number,
): Promise<void> => {
  const where = { userId_categoryId_month: { userId, categoryId, month } };
  if (cents === 0) {
    await db.categoryAssignment.deleteMany({ where: { userId, categoryId, month } });
    return;
  }
  const amount = fromCents(cents);
  await db.categoryAssignment.upsert({
    where,
    create: { userId, categoryId, month, amount },
    update: { amount },
  });
};

const cellCents = async (
  db: AssignmentClient,
  userId: string,
  categoryId: string,
  month: number,
): Promise<number> => {
  const row = await db.categoryAssignment.findUnique({
    where: { userId_categoryId_month: { userId, categoryId, month } },
    select: { amount: true },
  });
  return row ? toCents(row.amount) : 0;
};

/**
 * Sets how much is assigned to a category for a month (absolute, not a
 * delta). Ready to Assign may go negative; the page shows that as an error
 * the user fixes by un-assigning, rather than refusing the edit.
 */
export const setAssignment = async (
  userId: string,
  input: SetAssignmentInput,
): Promise<FrontendZbbMonth> => {
  const startMonth = await requireZeroBased(userId);
  assertWritableMonth(input.month, startMonth);
  await assertOwnCategories(userId, [input.categoryId]);
  await writeCell(prisma, userId, input.categoryId, input.month, toCents(input.amount));
  return getZbbMonth(userId, input.month);
};

/**
 * Moves money between two categories within one month, atomically. Either
 * side can be Ready to Assign, which has no cell of its own: moving there just
 * lowers the category's assignment (negative if it was funded in an earlier
 * month), and Ready to Assign picks up the difference.
 */
export const moveMoney = async (
  userId: string,
  input: MoveMoneyInput,
): Promise<FrontendZbbMonth> => {
  const startMonth = await requireZeroBased(userId);
  assertWritableMonth(input.month, startMonth);
  const sides = [
    { categoryId: input.fromCategoryId, sign: -1 },
    { categoryId: input.toCategoryId, sign: 1 },
  ].filter((side) => side.categoryId !== READY_TO_ASSIGN);
  await assertOwnCategories(
    userId,
    sides.map((side) => side.categoryId),
  );
  const cents = toCents(input.amount);
  await prisma.$transaction(async (tx) => {
    const current = await Promise.all(
      sides.map((side) => cellCents(tx, userId, side.categoryId, input.month)),
    );
    for (const [i, side] of sides.entries()) {
      await writeCell(tx, userId, side.categoryId, input.month, current[i] + side.sign * cents);
    }
  });
  return getZbbMonth(userId, input.month);
};

/**
 * Tops every category with a spending limit up to that limit for the month,
 * and every savings goal up to this month's need. All or nothing: if Ready to Assign can't cover the total, nothing is written
 * and the error names the shortfall.
 */
export const assignToTargets = async (userId: string, month: number): Promise<FrontendZbbMonth> => {
  const startMonth = await requireZeroBased(userId);
  assertWritableMonth(month, startMonth);
  const current = await getZbbMonth(userId, month);
  const topUps = targetTopUps(
    current.categories.map((c) => ({
      categoryId: c.categoryId,
      carriedInCents: toCents(c.carriedIn),
      assignedCents: toCents(c.assigned),
    })),
    new Map(
      current.categories.flatMap((c) =>
        c.target === null ? [] : [[c.categoryId, toCents(c.target)] as const],
      ),
    ),
    new Set(current.categories.flatMap((c) => (c.goal ? [c.categoryId] : []))),
  );
  if (topUps.length === 0) {
    return current;
  }
  const totalCents = topUps.reduce((sum, t) => sum + t.topUpCents, 0);
  const readyCents = toCents(current.readyToAssign);
  if (totalCents > readyCents) {
    throw new ServiceValidationError(
      `Reaching every target needs ${formatMoney(fromCents(totalCents))} but only ${formatMoney(fromCents(Math.max(0, readyCents)))} is ready to assign`,
    );
  }
  const assignedById = new Map(current.categories.map((c) => [c.categoryId, toCents(c.assigned)]));
  await prisma.$transaction(async (tx) => {
    for (const t of topUps) {
      const next = (assignedById.get(t.categoryId) ?? 0) + t.topUpCents;
      await writeCell(tx, userId, t.categoryId, month, next);
    }
  });
  return getZbbMonth(userId, month);
};

export type FrontendZbbOverview = {
  month: number;
  startMonth: number;
  readyToAssign: string;
  /** on-budget income (not transfers) dated in `month` */
  incomeThisMonth: string;
  assignedThisMonth: string;
  /** assigned to savings goal categories this month (part of assignedThisMonth) */
  savedThisMonth: string;
  /** category activity, leaving out goal categories except spending past what
   * the goal had saved: saving and spending saved money aren't new spending */
  spentThisMonth: string;
  /** sum of every category's available, negatives included */
  availableTotal: string;
  nextMonthAssigned: string;
  overspent: string;
  targetShortfall: string;
  /** cents, so the screen can size bars without re-parsing strings */
  health: CategoryHealth[];
  allocation: AllocationSlice[];
  suggestions: Suggestion[];
};

const SHORT_MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' });
const LONG_MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' });

/**
 * Everything the zero-based Overview shows: the month's numbers plus category
 * health, where the money sits and ranked suggestions (rules live in
 * `lib/budgets/zero-based-insights.ts`).
 */
export const getZbbOverview = async (
  userId: string,
  month: number,
  /** the viewer's, so pacing counts days on their clock */
  timeZone = 'UTC',
): Promise<FrontendZbbOverview> => {
  const zbb = await getZbbMonth(userId, month);
  const { start, end } = monthRange(month);
  const next = shiftMonth(month, 1);

  const [income, nextAssigned, goalEffects] = await Promise.all([
    prisma.transaction.aggregate({
      where: {
        userId,
        account: { onBudget: true },
        type: 'INCOME',
        isTransfer: false,
        date: { gte: start, lt: end },
      },
      _sum: { amount: true },
    }),
    prisma.categoryAssignment.aggregate({
      where: { userId, month: next },
      _sum: { amount: true },
    }),
    getGoalEffects(userId, month),
  ]);

  const categories = zbb.categories.map((c) => ({
    categoryId: c.categoryId,
    categoryName: c.categoryName,
    carriedInCents: toCents(c.carriedIn),
    assignedCents: toCents(c.assigned),
    activityCents: toCents(c.activity),
    availableCents: toCents(c.available),
    targetCents: c.target === null ? null : toCents(c.target),
    isGoal: c.goal !== null,
  }));
  const today = todayIn(timeZone);
  const isCurrentMonth = month === today.month;
  const nextMonthAssignedCents = toCents(nextAssigned._sum.amount ?? 0);

  const insights = buildZbbInsights({
    month,
    today: isCurrentMonth ? { day: today.day, daysInMonth: daysInMonth(month) } : null,
    readyToAssignCents: toCents(zbb.readyToAssign),
    categories,
    uncategorized: {
      count: zbb.uncategorizedOnBudget.count,
      cents: toCents(zbb.uncategorizedOnBudget.total),
    },
    nextMonthAssignedCents,
    nextMonthLabel: LONG_MONTH.format(monthRange(next).start),
    monthShortLabel: SHORT_MONTH.format(start),
  });

  const sum = (pick: (c: (typeof categories)[number]) => number): string =>
    fromCents(categories.reduce((total, c) => total + pick(c), 0));

  return {
    month,
    startMonth: zbb.startMonth,
    readyToAssign: zbb.readyToAssign,
    incomeThisMonth: fromCents(toCents(income._sum.amount ?? 0)),
    assignedThisMonth: sum((c) => c.assignedCents),
    // archived goals included, same as the Overview's saved figure
    savedThisMonth: fromCents(goalEffects.savedByMonth.get(month) ?? 0),
    spentThisMonth: fromCents(
      categories.reduce(
        (total, c) => total + (goalEffects.goalCategoryIds.has(c.categoryId) ? 0 : c.activityCents),
        goalEffects.uncoveredByMonth.get(month) ?? 0,
      ),
    ),
    availableTotal: sum((c) => c.availableCents),
    nextMonthAssigned: fromCents(nextMonthAssignedCents),
    overspent: fromCents(insights.overspentCents),
    targetShortfall: fromCents(insights.targetShortfallCents),
    health: insights.health,
    allocation: insights.allocation,
    suggestions: insights.suggestions,
  };
};
