export type PlanLine = { name: string; amount: number };

/** Bills to start from, with amounts the user is asked to correct. */
export const STARTER_BILLS: PlanLine[] = [
  { name: 'Rent', amount: 1500 },
  { name: 'Utilities', amount: 150 },
  { name: 'Insurance', amount: 120 },
];

/** Everyday categories and the share of what's left after bills each starts with. */
const EVERYDAY_SHARES: { name: string; share: number }[] = [
  { name: 'Groceries', share: 0.35 },
  { name: 'Dining', share: 0.12 },
  { name: 'Transport', share: 0.13 },
  { name: 'Other', share: 0.1 },
];

/** How much one tap on + or - moves a line. */
export const PLAN_STEP = 10;

export const sumPlan = (lines: PlanLine[]): number =>
  lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0) / 100;

/** Splits what's left after bills over the everyday categories, in whole steps. */
export const suggestEveryday = (left: number): PlanLine[] =>
  EVERYDAY_SHARES.map(({ name, share }) => ({
    name,
    amount: Math.floor((Math.max(left, 0) * share) / PLAN_STEP) * PLAN_STEP,
  }));
