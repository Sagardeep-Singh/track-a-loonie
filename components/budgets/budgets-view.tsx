'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { FormError, Label, Select } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { EmptyState } from '@/components/ui/empty-state';
import { RowAction } from '@/components/ui/row-action';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { AnimatedMoney } from '@/components/ui/animated-money';
import { Ring } from '@/components/ui/ring';
import { patchJSON, postJSON, deleteJSON } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { daysInMonth } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { budgetStatus, STATUS_BAR, STATUS_TEXT, type BudgetStatus } from '@/lib/ui/budget-status';
import { monthToRange } from '@/lib/period-selection';
import { transactionsHref } from '@/lib/transactions/transaction-filters';
import type { FrontendBudget } from '@/lib/services/budgets';
import type { FrontendCategory } from '@/lib/services/categories';
import type { UncategorizedMonthSummary } from '@/lib/services/categorize';

const MONTH_LABEL = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  year: 'numeric',
});

const monthLabel = (month: number): string =>
  MONTH_LABEL.format(new Date(Date.UTC(Math.floor(month / 100), (month % 100) - 1, 1)));

const MONTH_ONLY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' });
const monthOnly = (month: number): string =>
  MONTH_ONLY.format(new Date(Date.UTC(Math.floor(month / 100), (month % 100) - 1, 1)));

const STATUS_LABEL: Record<BudgetStatus, string> = {
  fine: 'On track',
  close: 'Close to the limit',
  over: 'Over budget',
};

/** `today` is the viewer's date, resolved on the server (see `todayIn`) so
 * SSR and hydration agree */
const paceText = (
  limit: number,
  spent: number,
  month: number,
  today: { month: number; day: number },
): string => {
  const total = daysInMonth(month);
  const elapsed = month === today.month ? today.day : month > today.month ? 0 : total;
  const remaining = Math.max(total - elapsed, 0);
  const days = `${remaining} ${remaining === 1 ? 'day' : 'days'}`;
  if (remaining === 0) return month === today.month ? 'Last day of the month' : 'Month finished';
  return spent >= limit
    ? `${days} left in the month`
    : `${formatMoney((limit - spent) / remaining)} a day for ${days}`;
};

export const BudgetsView = ({
  initialBudgets,
  categories,
  month,
  uncategorized,
  today,
}: {
  initialBudgets: FrontendBudget[];
  categories: FrontendCategory[];
  month: number;
  today: { month: number; day: number };
  uncategorized: UncategorizedMonthSummary;
}): React.ReactElement => {
  const router = useRouter();
  const budgetedCategoryIds = new Set(initialBudgets.map((b) => b.categoryId));
  const available = categories.filter((c) => !budgetedCategoryIds.has(c.id));

  const [showAddForm, setShowAddForm] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  // `available` changes with the month; a choice that's no longer in it reads as none
  const selectedCategoryId = available.some((c) => c.id === categoryId) ? categoryId : '';
  const [limitAmount, setLimitAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const startEdit = (budget: FrontendBudget): void => {
    setEditingId(budget.id);
    setEditValue(budget.limitAmount);
    setEditError(null);
  };

  const cancelEdit = (): void => {
    setEditingId(null);
    setEditError(null);
  };

  const handleEditSave = async (budget: FrontendBudget): Promise<void> => {
    setEditPending(true);
    setEditError(null);
    // A budget carried forward from an earlier month has a different id/month
    // than the one being viewed — editing it starts a new value from this
    // month forward instead of rewriting history.
    const startsNewMonth = budget.month !== month;
    const res = startsNewMonth
      ? await postJSON('/api/budgets', {
          categoryId: budget.categoryId,
          month,
          limitAmount: editValue,
        })
      : await patchJSON(`/api/budgets/${budget.id}`, { limitAmount: editValue });
    setEditPending(false);
    if (!res.ok) {
      setEditError('Could not update that budget.');
      return;
    }
    setEditingId(null);
    router.refresh();
  };

  const handleAdd = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const res = await postJSON('/api/budgets', {
      categoryId: selectedCategoryId,
      limitAmount,
      month,
    });
    setPending(false);
    if (!res.ok) {
      setError('Could not set that budget. It may already exist for this month.');
      return;
    }
    setCategoryId('');
    setLimitAmount('');
    setShowAddForm(false);
    router.refresh();
  };

  const confirmDeletingBudget = initialBudgets.find((b) => b.id === confirmDeleteId) ?? null;

  const handleDelete = async (id: string): Promise<void> => {
    setDeletePending(true);
    await deleteJSON(`/api/budgets/${id}`);
    setDeletePending(false);
    setConfirmDeleteId(null);
    router.refresh();
  };

  const totalLimit = initialBudgets.reduce((sum, b) => sum + Number(b.limitAmount), 0);
  const totalSpent = initialBudgets.reduce((sum, b) => sum + Number(b.spent), 0);
  const totalFraction = totalLimit > 0 ? totalSpent / totalLimit : 0;
  const totalStatus = budgetStatus(totalSpent, totalLimit);

  return (
    <div className="mt-6.5">
      {categories.length === 0 ? (
        <EmptyState
          title="Budgets need categories"
          description="Add a few categories first, then give each one a monthly limit."
          action={
            <ButtonLink href="/categories" icon={Plus}>
              Add categories
            </ButtonLink>
          }
        />
      ) : (
        <>
          {initialBudgets.length > 0 && (
            <div className="bg-paper-raised rounded-card p-5.5">
              <div className="flex items-baseline justify-between gap-2.5">
                <span className="text-ink-muted text-sm">
                  All {initialBudgets.length} budget{initialBudgets.length === 1 ? '' : 's'} for{' '}
                  {monthOnly(month)}
                </span>
                <span className={cn('text-sm font-semibold', STATUS_TEXT[totalStatus])}>
                  {STATUS_LABEL[totalStatus]}
                </span>
              </div>
              <div className="font-display mt-2 text-2xl">
                {formatMoney(Math.abs(totalLimit - totalSpent))}{' '}
                {totalStatus === 'over' ? 'over' : 'left'}
              </div>
              <div className="text-ink-muted mt-1 text-sm">
                {formatMoney(totalSpent)} spent of {formatMoney(totalLimit)}
              </div>
              <div className="bg-paper-sunk mt-3 flex h-2 overflow-hidden rounded-full">
                <span
                  className={cn('block', STATUS_BAR[totalStatus])}
                  style={{ width: `${Math.round(Math.min(totalFraction, 1) * 100)}%` }}
                />
              </div>
              {uncategorized.count > 0 && (
                <>
                  <div className="bg-line my-3.5 h-px" />
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                    <p className="text-ink-muted min-w-0 flex-1 basis-60 text-sm">
                      {uncategorized.count} transaction{uncategorized.count === 1 ? '' : 's'} (
                      {formatMoney(uncategorized.amount)}){' '}
                      {uncategorized.count === 1 ? 'has' : 'have'} no category yet, so{' '}
                      {uncategorized.count === 1 ? "it isn't" : "they aren't"} counted here.
                    </p>
                    <ButtonLink href="/categorize" variant="secondary">
                      Categorize {uncategorized.count === 1 ? 'it' : 'them'}
                    </ButtonLink>
                  </div>
                </>
              )}
            </div>
          )}

          {error && <FormError className="mt-3">{error}</FormError>}

          {initialBudgets.length > 0 && (
            <div className="mt-4.5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {initialBudgets.map((budget, index) => {
                const limit = Number(budget.limitAmount);
                const spent = Number(budget.spent);
                const status = budgetStatus(spent, limit);
                return (
                  <div
                    key={budget.id}
                    style={{ '--i': index } as React.CSSProperties}
                    className="group stagger-item bg-paper-raised rounded-card relative flex items-center gap-4 p-4.5 transition-colors sm:gap-5.5 sm:p-5.5"
                  >
                    <Ring
                      share={limit > 0 ? spent / limit : spent > 0 ? 1 : 0}
                      status={status}
                      size={88}
                    >
                      {limit > 0 && (
                        <span className="font-mono text-sm font-semibold">
                          {Math.round((spent / limit) * 100)}%
                        </span>
                      )}
                    </Ring>
                    <div className="min-w-0 flex-1">
                      {/* Stretched link: its ::after covers the whole card, so a
                          click anywhere opens the matching transactions. The
                          edit/remove controls sit above it (relative z-10). Spending
                          + hide transfers mirrors how `spent` is computed. */}
                      <Link
                        href={transactionsHref({
                          ...monthToRange(month),
                          categoryIds: [budget.categoryId],
                          type: 'EXPENSE',
                          hideTransfers: true,
                        })}
                        className="after:rounded-card block text-sm font-semibold after:absolute after:inset-0"
                      >
                        {budget.categoryName}
                      </Link>
                      <div
                        className={cn('font-display text-[23px] leading-7', STATUS_TEXT[status])}
                      >
                        <AnimatedMoney value={Math.abs(limit - spent)} />{' '}
                        {status === 'over' ? 'over' : 'left'}
                      </div>
                      <div className="text-ink-muted mt-0.5 text-sm">
                        {formatMoney(spent)} spent of {formatMoney(limit)}
                      </div>
                      {/* visible cue for the stretched link above */}
                      <span
                        aria-hidden="true"
                        className="text-iris mt-1 flex items-center gap-1 text-sm font-semibold group-hover:underline"
                      >
                        View transactions
                        <ArrowRight size={14} />
                      </span>
                      {editingId === budget.id ? (
                        <div className="relative z-10 mt-2.5">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleEditSave(budget);
                            }}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <div className="min-w-32 flex-1">
                              <MoneyInput
                                aria-label={`Monthly limit for ${budget.categoryName}`}
                                autoFocus
                                value={editValue}
                                onValueChange={setEditValue}
                                required
                              />
                            </div>
                            <Button type="submit" loading={editPending}>
                              Save
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={cancelEdit}
                              disabled={editPending}
                            >
                              Cancel
                            </Button>
                          </form>
                          {editError && <FormError className="mt-2">{editError}</FormError>}
                        </div>
                      ) : (
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3">
                          <span className="text-ink-muted min-w-0 text-xs">
                            {paceText(limit, spent, month, today)}
                          </span>
                          <span className="relative z-10 -mr-2 ml-auto flex shrink-0">
                            <RowAction icon={Pencil} onClick={() => startEdit(budget)}>
                              Edit
                            </RowAction>
                            <RowAction
                              icon={Trash2}
                              danger
                              onClick={() => setConfirmDeleteId(budget.id)}
                            >
                              Remove
                            </RowAction>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {showAddForm ? (
            <form
              onSubmit={handleAdd}
              className="bg-paper-raised rounded-card mt-4 flex max-w-xl flex-col gap-4 p-5.5"
            >
              <h2 className="font-display text-section">New budget</h2>
              <div>
                <Label htmlFor="budget-category">Category</Label>
                <Select
                  id="budget-category"
                  value={selectedCategoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                  autoFocus
                >
                  <option value="" disabled>
                    Choose a category
                  </option>
                  {available.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="budget-limit">Monthly limit</Label>
                <MoneyInput
                  id="budget-limit"
                  placeholder="0.00"
                  value={limitAmount}
                  onValueChange={setLimitAmount}
                  required
                />
              </div>
              <div className="flex gap-2.5">
                <Button type="submit" icon={Check} loading={pending}>
                  Set budget
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowAddForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            available.length > 0 &&
            (initialBudgets.length === 0 ? (
              <EmptyState
                title={`No budgets for ${monthOnly(month)} yet`}
                description="Pick a category and how much you want to spend on it in a month. You'll see what's left as you go."
                action={
                  <Button type="button" icon={Plus} onClick={() => setShowAddForm(true)}>
                    New budget
                  </Button>
                }
              />
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  icon={Plus}
                  onClick={() => setShowAddForm(true)}
                >
                  New budget
                </Button>
                <p className="text-ink-muted text-sm">
                  {available.length} categor{available.length === 1 ? 'y has' : 'ies have'} no limit
                  yet.
                </p>
              </div>
            ))
          )}
        </>
      )}
      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Remove budget"
        description={
          confirmDeletingBudget
            ? `Clears the ${confirmDeletingBudget.categoryName} budget from ${monthLabel(confirmDeletingBudget.month)} onward, including past months. You can set a new one anytime.`
            : ''
        }
        confirmLabel="Remove"
        pending={deletePending}
        onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
};
