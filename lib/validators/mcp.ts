import { z } from 'zod';
import { dateKeySchema } from '@/lib/validators/date';
import { transactionTypeSchema } from '@/lib/validators/transactions';

/** Input for the connector's tools. Descriptions are what Claude reads to fill them in. */

const monthSchema = z
  .number()
  .int()
  .min(190001)
  .max(299912)
  .refine((month) => month % 100 >= 1 && month % 100 <= 12, 'Enter a month as YYYYMM')
  .optional()
  .describe('Month as YYYYMM, such as 202612. Defaults to the current month in UTC.');

const idsSchema = z.array(z.string().max(50)).max(50).default([]);

export const noInputSchema = z.object({});

export const monthInputSchema = z.object({ month: monthSchema });

export const trendsInputSchema = z.object({
  month: monthSchema.describe('Last month of the period, as YYYYMM. Defaults to the current one.'),
  range: z
    .union([z.literal(3), z.literal(6), z.literal(12)])
    .default(3)
    .describe('How many months to cover.'),
});

export const netWorthInputSchema = z.object({
  range: z
    .union([z.literal(6), z.literal(12), z.literal(24)])
    .default(12)
    .describe('How many months to cover, ending with the current one.'),
});

export const searchTransactionsInputSchema = z.object({
  from: dateKeySchema.optional().describe('First day to include, as YYYY-MM-DD.'),
  to: dateKeySchema.optional().describe('Last day to include, as YYYY-MM-DD.'),
  accountIds: idsSchema.describe('Only these accounts. Ids come from list_accounts.'),
  categoryIds: idsSchema.describe('Only these categories. Ids come from list_categories.'),
  payee: z.string().max(120).default('').describe('Text the payee contains, in any case.'),
  type: transactionTypeSchema.optional(),
  amountMin: z.number().nonnegative().optional(),
  amountMax: z.number().nonnegative().optional(),
  hideTransfers: z.boolean().default(false),
  uncategorizedOnly: z.boolean().default(false),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: z
    .string()
    .max(200)
    .optional()
    .describe('nextCursor from the previous page. Keep every other field the same.'),
});

export type SearchTransactionsInput = z.infer<typeof searchTransactionsInputSchema>;
