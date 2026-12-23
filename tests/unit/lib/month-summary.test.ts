import { describe, expect, it } from 'vitest';
import { monthSummary, overLimitNote, type MonthTiming } from '@/lib/dashboard/month-summary';

const december = (overrides: Partial<MonthTiming> = {}): MonthTiming => ({
  name: 'December',
  phase: 'current',
  daysInMonth: 31,
  daysLeft: 9,
  ...overrides,
});

describe('monthSummary', () => {
  it('says what is left and what that means a day', () => {
    expect(monthSummary(3490, 3387.57, december())).toEqual({
      amount: '$102',
      label: 'left to spend',
      line: '$11.38 a day gets you to December 31.',
    });
  });

  it('cuts the amounts instead of rounding them up', () => {
    expect(monthSummary(100, 0.01, december()).amount).toBe('$99');
    expect(monthSummary(100, 95.5, december()).line).toBe('$0.50 a day gets you to December 31.');
  });

  it('counts an exactly used budget as nothing left, not over', () => {
    expect(monthSummary(0.3, 0.1 + 0.2, december())).toEqual({
      amount: '$0',
      label: 'left to spend',
      line: 'You have used all of December’s budget.',
    });
  });

  it('says how far over the month is', () => {
    expect(monthSummary(1000, 1080.5, december())).toEqual({
      amount: '$80',
      label: 'over budget',
      line: 'You are $80.50 over for December.',
    });
  });

  it('drops the daily amount on the last day', () => {
    expect(monthSummary(100, 88.62, december({ daysLeft: 0 })).line).toBe('$11.38 left for today.');
  });

  it('talks about a finished month in the past', () => {
    const past = december({ phase: 'past', daysLeft: 0 });
    expect(monthSummary(100, 40, past)).toEqual({
      amount: '$60',
      label: 'under budget',
      line: 'You finished December $60.00 under.',
    });
    expect(monthSummary(100, 140, past).line).toBe('You finished December $40.00 over.');
    expect(monthSummary(100, 100, past).line).toBe('You finished December right on budget.');
  });

  it('asks for a budget when there is none', () => {
    expect(monthSummary(0, 40, december())).toMatchObject({ amount: null, label: 'No budget yet' });
  });
});

describe('overLimitNote', () => {
  const budget = (categoryName: string, spent: string, limit = '100.00') => ({
    categoryName,
    spent,
    limit,
  });

  it('names the one budget past its limit', () => {
    expect(overLimitNote([budget('Dining', '174.36'), budget('Rent', '100.00')], 'current')).toBe(
      'Dining is $74.36 over. Everything else is inside its limit.',
    );
    expect(overLimitNote([budget('Dining', '174.36')], 'past')).toBe('Dining went $74.36 over.');
  });

  it('names two and counts more', () => {
    const over = ['Dining', 'Fun', 'Pets'].map((name) => budget(name, '120.00'));
    expect(overLimitNote(over.slice(0, 2), 'current')).toBe(
      'Dining and Fun are over their limits.',
    );
    expect(overLimitNote([...over, budget('Rent', '5.00')], 'current')).toBe(
      '3 budgets are over their limits. Everything else is inside its limit.',
    );
  });

  it('says so when nothing is over, and stays quiet without budgets', () => {
    expect(overLimitNote([budget('Rent', '100.00')], 'past')).toBe(
      'Every budget stayed inside its limit.',
    );
    expect(overLimitNote([], 'current')).toBe('');
  });
});
