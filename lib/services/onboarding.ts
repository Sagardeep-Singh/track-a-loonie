import { prisma } from '@/lib/db/prisma';
import { addStarterCategories } from '@/lib/services/defaults';
import type { CreateStarterPlanInput } from '@/lib/validators/onboarding';

/**
 * Saves the plan from the new-user intro: the starter categories, any extra
 * category the plan names (matched case-insensitively), and a budget for each
 * line. Budgets that already exist for the month are left alone, so sending the
 * plan twice changes nothing.
 */
export const createStarterPlan = async (
  userId: string,
  { month, budgets }: CreateStarterPlanInput,
): Promise<{ created: number }> => {
  await addStarterCategories(userId);

  return prisma.$transaction(async (tx) => {
    const idByName = async (): Promise<Map<string, string>> => {
      const categories = await tx.category.findMany({
        where: { userId },
        select: { id: true, name: true },
      });
      return new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
    };

    const existing = await idByName();
    const missing = budgets.filter((b) => !existing.has(b.name.toLowerCase()));
    if (missing.length > 0) {
      await tx.category.createMany({
        data: missing.map((b) => ({ userId, name: b.name })),
        skipDuplicates: true,
      });
    }

    const ids = missing.length > 0 ? await idByName() : existing;
    const { count } = await tx.budget.createMany({
      data: budgets.map((b) => ({
        userId,
        categoryId: ids.get(b.name.toLowerCase())!,
        month,
        limitAmount: b.limitAmount,
      })),
      skipDuplicates: true,
    });
    return { created: count };
  });
};
