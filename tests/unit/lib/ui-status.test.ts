import { describe, expect, it } from 'vitest';
import { budgetStatus } from '@/lib/ui/budget-status';
import { assignCategoryColors, categoryColorVar } from '@/lib/ui/category-color';
import { COIN_SIDES, coinPath, rimMarks, waterLevel } from '@/lib/ui/coin';
import { needsCategory } from '@/lib/transactions/transaction-filters';

describe('budgetStatus', () => {
  it('is fine, then close from 85%, then over only past the limit', () => {
    expect(budgetStatus(84.99, 100)).toBe('fine');
    expect(budgetStatus(85, 100)).toBe('close');
    expect(budgetStatus(100, 100)).toBe('close');
    expect(budgetStatus(100.01, 100)).toBe('over');
  });

  it('ignores float residue on an exactly used budget', () => {
    expect(budgetStatus(0.1 + 0.2, 0.3)).toBe('close');
  });

  it('treats spending against no limit as over, and nothing as fine', () => {
    expect(budgetStatus(5, 0)).toBe('over');
    expect(budgetStatus(0, 0)).toBe('fine');
  });
});

describe('assignCategoryColors', () => {
  it('gives up to six categories in one chart different colors', () => {
    const names = ['Groceries', 'Rent', 'Utilities', 'Transport', 'Dining', 'Other'];
    expect(new Set(assignCategoryColors(names).values()).size).toBe(6);
  });

  it('keeps a category on its own color when nothing clashes', () => {
    expect(assignCategoryColors(['Groceries']).get('Groceries')).toBe(
      categoryColorVar('Groceries'),
    );
  });

  it('does not depend on the order of the names', () => {
    const names = ['Rent', 'Groceries', 'Dining', 'Pets'];
    expect([...assignCategoryColors(names)]).toEqual([
      ...assignCategoryColors([...names].reverse()),
    ]);
  });
});

describe('coin geometry', () => {
  it('draws an 11-sided closed edge', () => {
    const path = coinPath(50, 48);
    expect(path.match(/Q/g)).toHaveLength(COIN_SIDES);
    expect(path.startsWith('M50.00 2.00')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
  });

  it('draws one mark per day in the range', () => {
    expect(rimMarks(50, 38, 42, 31, 0, 22).match(/M/g)).toHaveLength(22);
    expect(rimMarks(50, 38, 42, 31, 31, 31)).toBe('');
  });

  it('keeps a nearly empty or nearly full coin readable as such', () => {
    expect(waterLevel(-1)).toBe(0);
    expect(waterLevel(0.001)).toBe(0.06);
    expect(waterLevel(0.5)).toBe(0.5);
    expect(waterLevel(0.999)).toBe(0.94);
    expect(waterLevel(1)).toBe(1);
    expect(waterLevel(Number.NaN)).toBe(0);
  });
});

describe('needsCategory', () => {
  const row = { categoryId: null, isTransfer: false, isPayment: false };

  it('is true only for uncategorized spending and income', () => {
    expect(needsCategory(row)).toBe(true);
    expect(needsCategory({ ...row, categoryId: 'c1' })).toBe(false);
    expect(needsCategory({ ...row, isTransfer: true })).toBe(false);
    expect(needsCategory({ ...row, isPayment: true })).toBe(false);
  });
});
