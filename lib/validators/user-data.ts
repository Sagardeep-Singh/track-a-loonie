import { z } from 'zod';
import { ACCOUNT_TYPE_VALUES } from '@/lib/account-types';
import { SPREAD_MAX_MONTHS, SPREAD_MIN_MONTHS } from '@/lib/spread';

export const USER_DATA_FORMAT_VERSION = 5;
/** v1 predates zero-based budgeting, v2 predates savings goals, v3 predates
 * balance-tracked accounts and v4 still had card payments (`isPayment`);
 * their files still import, with the newer fields falling back to their
 * defaults and a card payment coming in as a transfer. */
const SUPPORTED_FORMAT_VERSIONS = [1, 2, 3, 4, USER_DATA_FORMAT_VERSION];
/** Enforced by the route before this schema even runs — see the byte-length
 * re-check in `app/api/settings/import/route.ts`. Exported so the client's
 * size precheck and error copy can derive from the same number. */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
/** Sum of rows across every array in `data`, checked below. Bounds
 * worst-case validation/transaction time independently of JSON verbosity. */
export const MAX_IMPORT_RECORDS = 50_000;

// Money is stored as `@db.Decimal(12, 2)` everywhere, so a valid file always
// carries exactly two decimal places — this also doubles as the
// non-negative check for every unsigned field, since the pattern has no
// leading `-`.
const unsignedDecimal = z.string().regex(/^\d+\.\d{2}$/, 'Amount must look like "12.34".');
const signedDecimal = z
  .string()
  .regex(/^-?\d+\.\d{2}$/, 'Amount must look like "12.34" or "-12.34".');

const accountSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(ACCOUNT_TYPE_VALUES),
  startingBalance: signedDecimal,
  statementDay: z.number().int().min(1).max(28).nullable(),
  /** v2+; absent in v1 files, where import derives it from `type` */
  onBudget: z.boolean().optional(),
  /** v4+; absent in older files, where every account was transaction-based */
  tracksBalance: z.boolean().optional(),
  createdAt: z.coerce.date(),
});

const balanceUpdateSchema = z.strictObject({
  id: z.string().min(1),
  accountId: z.string().min(1),
  balance: signedDecimal,
  date: z.coerce.date(),
  note: z.string().nullable(),
  createdAt: z.coerce.date(),
});

const categorySchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  isDefault: z.boolean(),
  createdAt: z.coerce.date(),
});

const importBatchSchema = z.strictObject({
  id: z.string().min(1),
  accountId: z.string().min(1),
  filename: z.string().min(1),
  filenameNormalized: z.string().min(1),
  status: z.enum(['ACTIVE', 'UNDONE']),
  rowCount: z.number().int().min(0),
  importedCount: z.number().int().min(0),
  skippedDuplicates: z.number().int().min(0),
  dateFrom: z.coerce.date(),
  dateTo: z.coerce.date(),
  createdAt: z.coerce.date(),
  undoneAt: z.coerce.date().nullable(),
});

const transactionSchema = z.strictObject({
  id: z.string().min(1),
  accountId: z.string().min(1),
  categoryId: z.string().min(1).nullable(),
  amount: unsignedDecimal,
  type: z.enum(['INCOME', 'EXPENSE']),
  date: z.coerce.date(),
  payee: z.string().max(120).nullable(),
  note: z.string().max(280).nullable(),
  importBatchId: z.string().min(1).nullable(),
  // only in files from v4 and earlier: a card payment imports as a transfer
  isPayment: z.boolean().optional(),
  isTransfer: z.boolean(),
  transferMatchId: z.string().min(1).nullable(),
  isReimbursable: z.boolean(),
  reimbursementExpectedAmount: unsignedDecimal.nullable(),
  reimbursementCompletedAt: z.coerce.date().nullable(),
  // optional so exports from before spreading existed still import;
  // spreadEndMonth is never in the file, it's recomputed on import
  spreadStartMonth: z
    .number()
    .int()
    .refine(
      (month) => month >= 190001 && month <= 999912 && month % 100 >= 1 && month % 100 <= 12,
      'Invalid spread start month.',
    )
    .nullable()
    .default(null),
  spreadMonths: z
    .number()
    .int()
    .min(SPREAD_MIN_MONTHS)
    .max(SPREAD_MAX_MONTHS)
    .nullable()
    .default(null),
  skippedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
});

// YYYYMM, 1900_01–9999_12, month part 01–12 — matches Budget.month's own
// documented range everywhere else this int is validated.
const budgetMonth = z
  .number()
  .int()
  .refine(
    (month) => month >= 190001 && month <= 999912 && month % 100 >= 1 && month % 100 <= 12,
    'Invalid budget month.',
  );

const budgetSchema = z.strictObject({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  month: budgetMonth,
  limitAmount: unsignedDecimal,
});

const categoryAssignmentSchema = z.strictObject({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  month: budgetMonth,
  amount: signedDecimal,
});

const budgetSettingsSchema = z.strictObject({
  mode: z.enum(['LIMITS', 'ZERO_BASED']),
  zbbStartMonth: budgetMonth.nullable(),
  /** absent in files exported before the setting existed */
  reimbursementsInExpenseMonth: z.boolean().optional(),
});

const savingsGoalSchema = z.strictObject({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  targetAmount: unsignedDecimal,
  targetMonth: budgetMonth,
  startMonth: budgetMonth,
  startingAmount: unsignedDecimal,
  archivedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
});

const categoryRuleSchema = z.strictObject({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  matchText: z.string().min(1),
  priority: z.number().int(),
});

const reimbursementLinkSchema = z.strictObject({
  id: z.string().min(1),
  expenseTransactionId: z.string().min(1),
  incomeTransactionId: z.string().min(1),
  amount: unsignedDecimal,
  createdAt: z.coerce.date(),
});

const dataSchema = z.strictObject({
  accounts: z.array(accountSchema),
  categories: z.array(categorySchema),
  importBatches: z.array(importBatchSchema),
  transactions: z.array(transactionSchema),
  budgets: z.array(budgetSchema),
  categoryRules: z.array(categoryRuleSchema),
  reimbursementLinks: z.array(reimbursementLinkSchema),
  /** v2+, like `budgetSettings`; absent in v1 files */
  categoryAssignments: z.array(categoryAssignmentSchema).optional(),
  /** null = the user never changed the budgeting mode (LIMITS) */
  budgetSettings: budgetSettingsSchema.nullable().optional(),
  /** v3+; absent in v1 and v2 files */
  savingsGoals: z.array(savingsGoalSchema).optional(),
  /** v4+; absent in v1-v3 files */
  balanceUpdates: z.array(balanceUpdateSchema).optional(),
});

const findDuplicateKey = (keys: string[]): string | null => {
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) return key;
    seen.add(key);
  }
  return null;
};

export const userDataFileSchema = z
  .strictObject({
    // Checked first and given its own message so a version mismatch reads
    // as "wrong version", not as a wall of unrelated shape errors.
    formatVersion: z.number().refine((v) => SUPPORTED_FORMAT_VERSIONS.includes(v), {
      message: 'This file was made by a different version of Track a Loonie.',
    }),
    exportedAt: z.string(), // metadata only, ignored on import
    user: z.strictObject({ email: z.string(), name: z.string().nullable() }),
    data: dataSchema,
  })
  .superRefine((file, ctx) => {
    const { data } = file;
    const categoryAssignments = data.categoryAssignments ?? [];
    const savingsGoals = data.savingsGoals ?? [];
    const balanceUpdates = data.balanceUpdates ?? [];
    const totalRecords =
      data.accounts.length +
      data.categories.length +
      data.importBatches.length +
      data.transactions.length +
      data.budgets.length +
      data.categoryRules.length +
      data.reimbursementLinks.length +
      categoryAssignments.length +
      savingsGoals.length +
      balanceUpdates.length;
    if (totalRecords > MAX_IMPORT_RECORDS) {
      ctx.addIssue({
        code: 'custom',
        path: ['data'],
        message: `This file has ${totalRecords} records, over the ${MAX_IMPORT_RECORDS.toLocaleString()} limit.`,
      });
      // Every other check below is relative to record contents; skipping
      // them on an oversized file avoids a slow validation pass whose
      // result is discarded anyway.
      return;
    }

    // --- id uniqueness within each array ---
    const idDuplicateChecks: [string, { id: string }[]][] = [
      ['accounts', data.accounts],
      ['categories', data.categories],
      ['importBatches', data.importBatches],
      ['transactions', data.transactions],
      ['budgets', data.budgets],
      ['categoryRules', data.categoryRules],
      ['reimbursementLinks', data.reimbursementLinks],
      ['categoryAssignments', categoryAssignments],
      ['savingsGoals', savingsGoals],
      ['balanceUpdates', balanceUpdates],
    ];
    for (const [path, rows] of idDuplicateChecks) {
      const duplicate = findDuplicateKey(rows.map((r) => r.id));
      if (duplicate) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', path],
          message: `Duplicate id "${duplicate}" in ${path}.`,
        });
      }
    }

    // --- referential integrity ---
    const accountIds = new Set(data.accounts.map((a) => a.id));
    const categoryIds = new Set(data.categories.map((c) => c.id));
    const importBatchIds = new Set(data.importBatches.map((b) => b.id));
    const transactionIds = new Set(data.transactions.map((t) => t.id));

    data.importBatches.forEach((batch, i) => {
      if (!accountIds.has(batch.accountId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'importBatches', i, 'accountId'],
          message: 'References an account not in this file.',
        });
      }
    });

    const expectedByExpenseId = new Map<string, number>();
    for (const t of data.transactions) {
      if (t.isReimbursable && t.reimbursementExpectedAmount !== null) {
        expectedByExpenseId.set(t.id, Number(t.reimbursementExpectedAmount));
      }
    }
    const transferMatchGroups = new Map<string, number>();

    const trackedAccountIds = new Set(
      data.accounts.filter((a) => a.tracksBalance).map((a) => a.id),
    );
    balanceUpdates.forEach((update, i) => {
      if (!trackedAccountIds.has(update.accountId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'balanceUpdates', i, 'accountId'],
          message: 'References an account not tracked by balance in this file.',
        });
      }
    });

    data.transactions.forEach((t, i) => {
      const path = (field: string): (string | number)[] => ['data', 'transactions', i, field];
      if (!accountIds.has(t.accountId)) {
        ctx.addIssue({ code: 'custom', path: path('accountId'), message: 'Unknown account.' });
      }
      if (trackedAccountIds.has(t.accountId)) {
        ctx.addIssue({
          code: 'custom',
          path: path('accountId'),
          message: 'A balance-tracked account cannot hold transactions.',
        });
      }
      if (t.categoryId !== null && !categoryIds.has(t.categoryId)) {
        ctx.addIssue({ code: 'custom', path: path('categoryId'), message: 'Unknown category.' });
      }
      if (t.importBatchId !== null && !importBatchIds.has(t.importBatchId)) {
        ctx.addIssue({
          code: 'custom',
          path: path('importBatchId'),
          message: 'Unknown import batch.',
        });
      }

      // isReimbursable <=> reimbursementExpectedAmount !== null
      if (t.isReimbursable !== (t.reimbursementExpectedAmount !== null)) {
        ctx.addIssue({
          code: 'custom',
          path: path('isReimbursable'),
          message: 'isReimbursable must agree with reimbursementExpectedAmount.',
        });
      }
      if (
        t.reimbursementExpectedAmount !== null &&
        Number(t.reimbursementExpectedAmount) > Number(t.amount)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: path('reimbursementExpectedAmount'),
          message: 'Cannot exceed the transaction amount.',
        });
      }
      if (t.isReimbursable && (t.isTransfer || t.isPayment)) {
        ctx.addIssue({
          code: 'custom',
          path: path('isReimbursable'),
          message: 'A reimbursable expense cannot also be a transfer.',
        });
      }
      if ((t.spreadStartMonth === null) !== (t.spreadMonths === null)) {
        ctx.addIssue({
          code: 'custom',
          path: path('spreadMonths'),
          message: 'spreadStartMonth and spreadMonths must both be set or both be null.',
        });
      }
      if (
        t.spreadMonths !== null &&
        (t.type !== 'EXPENSE' || t.isTransfer || t.isPayment || t.isReimbursable)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: path('spreadMonths'),
          message: 'Only a plain expense can be spread (not income, a transfer or reimbursable).',
        });
      }
      if (t.reimbursementCompletedAt !== null && !t.isReimbursable) {
        ctx.addIssue({
          code: 'custom',
          path: path('reimbursementCompletedAt'),
          message: 'Only a reimbursable expense can be marked fully reimbursed.',
        });
      }
      if (t.transferMatchId !== null) {
        transferMatchGroups.set(
          t.transferMatchId,
          (transferMatchGroups.get(t.transferMatchId) ?? 0) + 1,
        );
      }
    });

    for (const [matchId, count] of transferMatchGroups) {
      if (count > 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'transactions'],
          message: `transferMatchId "${matchId}" is shared by ${count} transactions; at most 2 allowed.`,
        });
      }
    }

    data.budgets.forEach((budget, i) => {
      if (!categoryIds.has(budget.categoryId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'budgets', i, 'categoryId'],
          message: 'Unknown category.',
        });
      }
    });
    const budgetKeyDuplicate = findDuplicateKey(
      data.budgets.map((b) => `${b.categoryId}:${b.month}`),
    );
    if (budgetKeyDuplicate) {
      ctx.addIssue({
        code: 'custom',
        path: ['data', 'budgets'],
        message: 'Duplicate budget for the same category and month.',
      });
    }

    categoryAssignments.forEach((assignment, i) => {
      if (!categoryIds.has(assignment.categoryId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'categoryAssignments', i, 'categoryId'],
          message: 'Unknown category.',
        });
      }
    });
    if (findDuplicateKey(categoryAssignments.map((a) => `${a.categoryId}:${a.month}`))) {
      ctx.addIssue({
        code: 'custom',
        path: ['data', 'categoryAssignments'],
        message: 'Duplicate assignment for the same category and month.',
      });
    }

    const budgetedCategoryIds = new Set(data.budgets.map((b) => b.categoryId));
    savingsGoals.forEach((goal, i) => {
      const path = (field: string): (string | number)[] => ['data', 'savingsGoals', i, field];
      if (!categoryIds.has(goal.categoryId)) {
        ctx.addIssue({ code: 'custom', path: path('categoryId'), message: 'Unknown category.' });
      }
      if (budgetedCategoryIds.has(goal.categoryId)) {
        ctx.addIssue({
          code: 'custom',
          path: path('categoryId'),
          message: 'A category with a savings goal cannot also have a spending limit.',
        });
      }
      if (goal.targetMonth < goal.startMonth) {
        ctx.addIssue({
          code: 'custom',
          path: path('targetMonth'),
          message: 'The target month cannot be before the start month.',
        });
      }
      if (Number(goal.startingAmount) >= Number(goal.targetAmount)) {
        ctx.addIssue({
          code: 'custom',
          path: path('startingAmount'),
          message: 'The starting amount must be less than the target.',
        });
      }
    });
    if (findDuplicateKey(savingsGoals.map((g) => g.categoryId))) {
      ctx.addIssue({
        code: 'custom',
        path: ['data', 'savingsGoals'],
        message: 'A category can have only one savings goal.',
      });
    }

    data.categoryRules.forEach((rule, i) => {
      if (!categoryIds.has(rule.categoryId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'categoryRules', i, 'categoryId'],
          message: 'Unknown category.',
        });
      }
    });

    const categoryNameDuplicate = findDuplicateKey(
      data.categories.map((c) => c.name.trim().toLowerCase()),
    );
    if (categoryNameDuplicate) {
      ctx.addIssue({
        code: 'custom',
        path: ['data', 'categories'],
        message: `Duplicate category name "${categoryNameDuplicate}".`,
      });
    }

    const linkedByExpenseId = new Map<string, number>();
    data.reimbursementLinks.forEach((link, i) => {
      const path = (field: string): (string | number)[] => ['data', 'reimbursementLinks', i, field];
      if (!transactionIds.has(link.expenseTransactionId)) {
        ctx.addIssue({
          code: 'custom',
          path: path('expenseTransactionId'),
          message: 'Unknown transaction.',
        });
      }
      if (!transactionIds.has(link.incomeTransactionId)) {
        ctx.addIssue({
          code: 'custom',
          path: path('incomeTransactionId'),
          message: 'Unknown transaction.',
        });
      }
      linkedByExpenseId.set(
        link.expenseTransactionId,
        (linkedByExpenseId.get(link.expenseTransactionId) ?? 0) + Number(link.amount),
      );
    });
    const linkKeyDuplicate = findDuplicateKey(
      data.reimbursementLinks.map((l) => `${l.expenseTransactionId}:${l.incomeTransactionId}`),
    );
    if (linkKeyDuplicate) {
      ctx.addIssue({
        code: 'custom',
        path: ['data', 'reimbursementLinks'],
        message: 'Duplicate reimbursement link between the same two transactions.',
      });
    }

    const expenseById = new Map(data.transactions.map((t) => [t.id, t]));
    const incomeById = expenseById;
    data.reimbursementLinks.forEach((link, i) => {
      const expense = expenseById.get(link.expenseTransactionId);
      const income = incomeById.get(link.incomeTransactionId);
      if (expense && (expense.type !== 'EXPENSE' || !expense.isReimbursable)) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'reimbursementLinks', i, 'expenseTransactionId'],
          message: 'Must reference a reimbursable expense.',
        });
      }
      if (income && income.type !== 'INCOME') {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'reimbursementLinks', i, 'incomeTransactionId'],
          message: 'Must reference an income transaction.',
        });
      }
    });
    for (const [expenseId, linkedTotal] of linkedByExpenseId) {
      const expected = expectedByExpenseId.get(expenseId);
      if (expected !== undefined && linkedTotal > expected) {
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'reimbursementLinks'],
          message: `Linked total for expense "${expenseId}" exceeds its expected reimbursement.`,
        });
      }
    }
  });

export type UserDataFile = z.infer<typeof userDataFileSchema>;
