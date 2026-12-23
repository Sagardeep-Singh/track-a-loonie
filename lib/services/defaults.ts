import { prisma } from '@/lib/db/prisma';

export const DEFAULT_CATEGORIES = [
  'Groceries',
  'Rent',
  'Utilities',
  'Transport',
  'Dining',
  'Income',
  'Other',
];

export const DEFAULT_RULES: Record<string, string[]> = {
  Groceries: ['grocery', 'supermarket', 'whole foods', 'trader joe', 'safeway', 'kroger'],
  Rent: ['rent', 'landlord', 'property management'],
  Utilities: ['electric', 'water bill', 'gas company', 'internet', 'utility', 'comcast', 'verizon'],
  Transport: ['uber', 'lyft', 'gas station', 'transit', 'parking', 'shell', 'chevron'],
  Dining: ['restaurant', 'coffee', 'cafe', 'starbucks', 'doordash', 'grubhub'],
  Income: ['payroll', 'salary', 'direct deposit', 'paycheck'],
};

/**
 * Provisions the starter categories, category rules, and checking account
 * for a brand-new user. Used only by the dev seed script — real sign-ups
 * (credentials and Google) intentionally start with no prepopulated data.
 */
export const provisionDefaultsForUser = async (userId: string): Promise<void> => {
  await prisma.category.createMany({
    data: DEFAULT_CATEGORIES.map((name) => ({ userId, name, isDefault: true })),
  });
  const categories = await prisma.category.findMany({ where: { userId } });
  const categoryIdByName = new Map(categories.map((c) => [c.name, c.id]));

  await prisma.categoryRule.createMany({
    data: Object.entries(DEFAULT_RULES).flatMap(([categoryName, matchTexts]) => {
      const categoryId = categoryIdByName.get(categoryName);
      if (!categoryId) return [];
      return matchTexts.map((matchText, index) => ({
        userId,
        categoryId,
        matchText,
        priority: index,
      }));
    }),
  });

  await prisma.account.create({
    data: { userId, name: 'Chequing', type: 'CHECKING', startingBalance: 0 },
  });
};

/**
 * Adds the starter categories (and their rules) that the user doesn't already
 * have, matching names case-insensitively, so repeating it is harmless. This is
 * the opt-in path for real sign-ups, offered from the dashboard's setup card.
 */
export const addStarterCategories = async (userId: string): Promise<{ created: number }> => {
  const existing = await prisma.category.findMany({ where: { userId }, select: { name: true } });
  const taken = new Set(existing.map((c) => c.name.toLowerCase()));
  const missing = DEFAULT_CATEGORIES.filter((name) => !taken.has(name.toLowerCase()));
  if (missing.length === 0) return { created: 0 };

  await prisma.category.createMany({
    data: missing.map((name) => ({ userId, name, isDefault: true })),
    skipDuplicates: true,
  });
  const created = await prisma.category.findMany({
    where: { userId, name: { in: missing } },
    select: { id: true, name: true },
  });

  const rules = created.flatMap(({ id, name }) =>
    (DEFAULT_RULES[name] ?? []).map((matchText, index) => ({
      userId,
      categoryId: id,
      matchText,
      priority: index,
    })),
  );
  if (rules.length > 0) {
    await prisma.categoryRule.createMany({ data: rules });
  }

  return { created: created.length };
};

/**
 * What a new user still needs before the dashboard can show anything: an
 * account that takes transactions (balance-tracked ones don't) and at least
 * one category. Two counts, cheap enough to run on every dashboard load.
 */
export const getSetupStatus = async (
  userId: string,
): Promise<{ hasTransactionAccount: boolean; hasCategories: boolean }> => {
  const [accounts, categories] = await Promise.all([
    prisma.account.count({ where: { userId, tracksBalance: false } }),
    prisma.category.count({ where: { userId } }),
  ]);
  return { hasTransactionAccount: accounts > 0, hasCategories: categories > 0 };
};
