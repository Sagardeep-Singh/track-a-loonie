import { describe, expect, it } from 'vitest';
import { budgetStatus } from '@/lib/ui/budget-status';
import { assignCategoryColors, categoryColorVar } from '@/lib/ui/category-color';
import { RING_SIDES, ringFill, ringPath, ringStroke } from '@/lib/ui/ring';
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

describe('ring geometry', () => {
  it('draws a closed outline with 11 corners, starting at the top', () => {
    const path = ringPath(50, 45);
    expect(path.split('L')).toHaveLength(RING_SIDES);
    expect(path.startsWith('M50.00 5.00')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
  });

  it('fills by the share used and never past full', () => {
    expect(ringFill(0)).toBe(0);
    expect(ringFill(0.5)).toBe(50);
    expect(ringFill(1.34)).toBe(100);
    expect(ringFill(-0.2)).toBe(0);
    expect(ringFill(Number.NaN)).toBe(0);
  });

  it('draws small rings with a heavier line', () => {
    expect(ringStroke(28)).toBeGreaterThan(ringStroke(88));
    expect(ringStroke(88)).toBeGreaterThan(ringStroke(228));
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
