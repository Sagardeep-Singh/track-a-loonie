import { z } from 'zod';

export const createStarterPlanSchema = z.object({
  month: z.number().int().min(190001).max(299912),
  budgets: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        limitAmount: z.number().positive().max(9_999_999_999),
      }),
    )
    .min(1)
    .max(20)
    .refine(
      (budgets) => new Set(budgets.map((b) => b.name.toLowerCase())).size === budgets.length,
      { message: 'Each category can only be listed once' },
    ),
});

export type CreateStarterPlanInput = z.infer<typeof createStarterPlanSchema>;
