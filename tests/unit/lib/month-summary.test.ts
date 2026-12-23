import { describe, expect, it } from 'vitest';
import { monthSummary, type MonthTiming } from '@/lib/dashboard/month-summary';

const december = (overrides: Partial<MonthTiming> = {}): MonthTiming => ({
  name: 'December',
  phase: 'current',
  daysInMonth: 31,
  daysLeft: 9,
  ...overrides,
});

describe('monthSummary', () => {
  it('says what is left and what that means a day', () => {
    expect(monthSummary(1000, 550, december())).toEqual({
      headline: '$450 left to spend',
      detail: 'About $50 a day until December 31.',
    });
  });

  it('does not round a small daily amount up to a dollar', () => {
    expect(monthSummary(100, 95.5, december()).detail).toBe(
      'Less than $1 a day until December 31.',
    );
  });

  it('counts an exactly used budget as nothing left, not over', () => {
    expect(monthSummary(0.3, 0.1 + 0.2, december()).headline).toBe('$0 left to spend');
  });

  it('says how far over the month is', () => {
    expect(monthSummary(1000, 1080.5, december())).toEqual({
      headline: '$80.50 over',
      detail: "That's more than you budgeted for December.",
    });
  });

  it('drops the daily amount on the last day', () => {
    expect(monthSummary(100, 40, december({ daysLeft: 0 })).detail).toBe(
      'Today is the last day of December.',
    );
  });

  it('talks about a finished month in the past', () => {
    const past = december({ phase: 'past', daysLeft: 0 });
    expect(monthSummary(100, 40, past)).toEqual({
      headline: '$60 under',
      detail: 'You finished December under budget.',
    });
    expect(monthSummary(100, 140, past).detail).toBe('You finished December over budget.');
  });

  it('asks for a budget when there is none', () => {
    expect(monthSummary(0, 40, december()).headline).toBe('No budget yet');
  });
});
