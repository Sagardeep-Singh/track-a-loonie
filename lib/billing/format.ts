const PREFIX: Record<string, string> = { cad: 'C$', usd: 'US$' };

/** `400, 'cad'` → "C$4", `450, 'cad'` → "C$4.50"; matches the pricing page. */
export const formatPlanPrice = (unitAmount: number, currency: string): string => {
  const amount = unitAmount / 100;
  const value = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  return `${PREFIX[currency.toLowerCase()] ?? `${currency.toUpperCase()} `}${value}`;
};

/** What 12 monthly payments cost over one yearly one, in cents; 0 when yearly isn't cheaper. */
export const yearlySaving = (monthlyAmount: number, yearlyAmount: number): number =>
  Math.max(0, monthlyAmount * 12 - yearlyAmount);

export const intervalLabel = (interval: string): string =>
  interval === 'year' ? 'per year' : 'per month';
