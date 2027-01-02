'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRightLeft, Check, Goal, Target } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { FormError, Label, Select } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { EmptyState } from '@/components/ui/empty-state';
import { RowAction } from '@/components/ui/row-action';
import { ResponsiveDialog } from '@/components/ui/responsive-dialog';
import { Ring } from '@/components/ui/ring';
import { READY_TO_ASSIGN } from '@/lib/budgets/zero-based-math';
import { deleteJSON, getJSON, patchJSON, postJSON, putJSON } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { CLOSE_AT } from '@/lib/ui/budget-status';
import { monthLabel } from '@/lib/period-selection';
import type { FrontendZbbCategory, FrontendZbbMonth } from '@/lib/services/zeroBased';
import { zeroBasedCategoryHref } from '@/lib/dashboard/drilldown';
import { formatMoney } from '@/lib/format';

const withoutKey = (record: Record<string, string>, key: string): Record<string, string> => {
  const next = { ...record };
  delete next[key];
  return next;
};

/**
 * How much of what the category had to spend this month (carried in plus
 * assigned) its activity used, matching what the Overview rings show. Spending
 * with nothing funded reads as fully over.
 */
const spentFraction = (category: FrontendZbbCategory): number => {
  const funded = Number(category.carriedIn) + Number(category.assigned);
  const spent = Math.max(Number(category.activity), 0);
  if (funded <= 0) return spent > 0 ? 2 : 0;
  return spent / funded;
};

type MoveDraft = { fromCategoryId: string; toCategoryId: string; amount: string };
type TargetDraft = { category: FrontendZbbCategory; amount: string };

const readyTone = (ready: number): { text: string; label: string; detail: string } => {
  if (ready < 0) {
    return {
      text: 'text-rose',
      label: 'Over-assigned',
      detail: "You've assigned more than you have. Take money back from a category to fix it.",
    };
  }
  if (ready > 0) {
    return {
      text: 'text-ink',
      label: 'Ready to assign',
      detail: 'Give these dollars a job. Assigning to savings counts.',
    };
  }
  return { text: 'text-sky', label: 'All assigned', detail: 'Every dollar has a job.' };
};

/**
 * Zero-based Budgets screen: Ready to Assign up top, then one row per
 * category with an editable assigned amount. Every write returns the
 * recomputed month, so the screen updates from the response instead of a
 * full refresh. The page keys this component by month, so navigating resets
 * the local state.
 */
export const ZeroBasedView = ({
  initialMonth,
}: {
  initialMonth: FrontendZbbMonth;
}): React.ReactElement => {
  const router = useRouter();
  const [data, setMonthData] = useState(initialMonth);
  // the screen updates from each response; the refresh is for the server-rendered
  // parts around it, like the savings goal cards that count assignments
  const setData = (next: FrontendZbbMonth): void => {
    setMonthData(next);
    router.refresh();
  };
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [move, setMove] = useState<MoveDraft | null>(null);
  const [movePending, setMovePending] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [targetsPending, setTargetsPending] = useState(false);
  const [targetEdit, setTargetEdit] = useState<TargetDraft | null>(null);
  const [targetPending, setTargetPending] = useState(false);
  const [targetError, setTargetError] = useState<string | null>(null);
  // stable so the mobile sheet's focus/scroll-lock effect doesn't rerun on
  // every keystroke
  const closeTarget = useCallback((): void => setTargetEdit(null), []);
  const closeMove = useCallback((): void => setMove(null), []);

  const { month, startMonth, categories, uncategorizedOnBudget } = data;
  const ready = Number(data.readyToAssign);
  const tone = readyTone(ready);
  const hasTargets = categories.some((c) => c.target !== null);

  if (month < startMonth) {
    return (
      <div className="bg-paper-raised rounded-card mt-6.5 p-8 text-center">
        <p className="text-ink-muted text-sm">
          Zero-based budgeting started in {monthLabel(startMonth)}. Earlier months have no
          assignments.
        </p>
      </div>
    );
  }

  const saveAssigned = async (category: FrontendZbbCategory): Promise<void> => {
    const draft = drafts[category.categoryId];
    if (draft === undefined) return;
    if (draft.trim() === '' || Number(draft) === Number(category.assigned)) {
      setDrafts((prev) => withoutKey(prev, category.categoryId));
      return;
    }
    setSavingId(category.categoryId);
    setError(null);
    const res = await putJSON<FrontendZbbMonth>('/api/budgets/assignments', {
      categoryId: category.categoryId,
      month,
      amount: draft,
    });
    setSavingId(null);
    if (!res.ok) {
      setError(res.error ?? `Could not update ${category.categoryName}.`);
      return;
    }
    setDrafts((prev) => withoutKey(prev, category.categoryId));
    setData(res.data);
  };

  const openMove = (category: FrontendZbbCategory): void => {
    const overspent = Number(category.available) < 0;
    // "Cover" pulls money into an overspent row from a funded one; "Move"
    // pushes money out, back to Ready to Assign unless another row is picked
    const other = categories.find(
      (c) => c.categoryId !== category.categoryId && Number(c.available) > 0,
    );
    setMoveError(null);
    setMove({
      fromCategoryId: overspent ? (other?.categoryId ?? '') : category.categoryId,
      toCategoryId: overspent ? category.categoryId : READY_TO_ASSIGN,
      amount: overspent ? Math.abs(Number(category.available)).toFixed(2) : '',
    });
  };

  const submitMove = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!move) return;
    setMovePending(true);
    setMoveError(null);
    const res = await postJSON<FrontendZbbMonth>('/api/budgets/assignments/move', {
      ...move,
      month,
    });
    setMovePending(false);
    if (!res.ok) {
      setMoveError(res.error ?? 'Could not move that money.');
      return;
    }
    setData(res.data);
    setMove(null);
  };

  const assignTargets = async (): Promise<void> => {
    setTargetsPending(true);
    setError(null);
    const res = await postJSON<FrontendZbbMonth>('/api/budgets/assignments/targets', { month });
    setTargetsPending(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not assign to targets.');
      return;
    }
    setData(res.data);
  };

  const openTarget = (category: FrontendZbbCategory): void => {
    setTargetError(null);
    setTargetEdit({ category, amount: category.target ?? '' });
  };

  /**
   * Targets are spending limits, written through the same /api/budgets calls
   * the limits screen uses: a target set in this month is patched in place, one
   * carried from an earlier month forks a new value from this month on.
   */
  const saveTarget = async (remove: boolean): Promise<void> => {
    if (!targetEdit) return;
    const { category, amount } = targetEdit;
    setTargetPending(true);
    setTargetError(null);
    const res = remove
      ? await deleteJSON(`/api/budgets/${category.targetBudgetId}`)
      : category.targetBudgetId && category.targetMonth === month
        ? await patchJSON(`/api/budgets/${category.targetBudgetId}`, { limitAmount: amount })
        : await postJSON('/api/budgets', {
            categoryId: category.categoryId,
            month,
            limitAmount: amount,
          });
    if (!res.ok) {
      setTargetPending(false);
      setTargetError(remove ? 'Could not remove that target.' : 'Enter an amount above zero.');
      return;
    }
    const refreshed = await getJSON<FrontendZbbMonth>(`/api/budgets/assignments?month=${month}`);
    setTargetPending(false);
    if (refreshed.ok) setData(refreshed.data);
    setTargetEdit(null);
  };

  return (
    <div className="mt-6.5">
      <div className="bg-paper-raised rounded-card p-5.5" data-testid="ready-to-assign">
        <div className="flex items-baseline justify-between gap-2.5">
          <span className="text-ink-muted text-xs">{tone.label}</span>
          <span className="text-ink-muted text-xs">{monthLabel(month)}</span>
        </div>
        <div className={cn('font-display mt-2 text-2xl tabular-nums', tone.text)}>
          {formatMoney(ready)}
        </div>
        <p className="text-ink-muted mt-1.5 text-xs leading-snug">{tone.detail}</p>
        {hasTargets && (
          <Button
            type="button"
            icon={Target}
            loading={targetsPending}
            onClick={assignTargets}
            className="mt-3.5"
          >
            Assign to targets
          </Button>
        )}
        {uncategorizedOnBudget.count > 0 && (
          <>
            <div className="bg-line my-3.5 h-px" />
            <p className="text-ink-muted text-xs leading-snug">
              {uncategorizedOnBudget.count} uncategorized expense
              {uncategorizedOnBudget.count === 1 ? '' : 's'} (
              {formatMoney(uncategorizedOnBudget.total)}) came out of Ready to Assign instead of a
              category.
            </p>
            <ButtonLink href="/categorize" variant="secondary" className="mt-2.5">
              Categorize them
            </ButtonLink>
          </>
        )}
      </div>

      {error && <FormError className="mt-3">{error}</FormError>}

      {categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Add the things you spend on, then give each one its share of your money."
          action={<ButtonLink href="/categories">Add categories</ButtonLink>}
        />
      ) : (
        <div className="bg-paper-raised rounded-card mt-4.5 overflow-hidden">
          <div className="text-ink-muted border-line hidden grid-cols-[minmax(0,1fr)_9rem_7rem_7rem_5.5rem] gap-3 border-b px-5 py-2.5 text-xs sm:grid">
            <span>Category</span>
            <span className="text-right">Assigned</span>
            <span className="text-right">Activity</span>
            <span className="text-right">Available</span>
            <span />
          </div>
          <ul>
            {categories.map((c) => {
              const available = Number(c.available);
              const overspent = available < 0;
              const pillClass = cn(
                'rounded-full px-2.5 py-0.5 font-mono text-sm font-semibold tabular-nums',
                overspent
                  ? 'bg-rose-soft text-rose'
                  : available > 0
                    ? 'bg-sky-soft text-sky'
                    : 'bg-paper-sunk text-ink-muted',
              );
              return (
                <li
                  key={c.categoryId}
                  data-testid={`zbb-row-${c.categoryName}`}
                  className={cn(
                    'border-line grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b px-5 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_9rem_7rem_7rem_5.5rem]',
                    overspent && 'bg-rose-soft/40',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Ring
                      share={overspent ? 1 : spentFraction(c)}
                      status={overspent ? 'over' : spentFraction(c) >= CLOSE_AT ? 'close' : 'fine'}
                    />
                    <div className="min-w-0">
                      <Link
                        href={zeroBasedCategoryHref(month, c.categoryId)}
                        className="block truncate text-sm font-semibold underline-offset-2 hover:underline"
                      >
                        {c.categoryName}
                      </Link>
                      <div className="text-ink-muted flex flex-wrap items-center gap-x-1.5 font-mono text-xs tabular-nums">
                        {Number(c.carriedIn) !== 0 && (
                          <span>{formatMoney(c.carriedIn)} carried in,</span>
                        )}
                        {c.goal ? (
                          // a goal's target is its monthly need; it's edited
                          // from the Savings goals section, not as a limit
                          <span
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                            title={`Goal ${formatMoney(c.goal.targetAmount)} by ${monthLabel(c.goal.targetMonth)}`}
                          >
                            <Goal size={12} />
                            {formatMoney(c.target ?? 0)} needed this month
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openTarget(c)}
                            className="hover:text-iris inline-flex min-h-11 cursor-pointer items-center gap-1 whitespace-nowrap underline-offset-2 hover:underline lg:min-h-6"
                            aria-label={`${c.target === null ? 'Set' : 'Edit'} target for ${c.categoryName}`}
                          >
                            <Target size={12} />
                            {c.target === null ? 'Set target' : `target ${formatMoney(c.target)}`}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="col-start-2 row-start-1 flex w-24 items-center justify-end gap-1 justify-self-end sm:col-start-auto sm:row-start-auto sm:w-auto">
                    <label htmlFor={`assigned-${c.categoryId}`} className="sr-only">
                      Assigned to {c.categoryName}
                    </label>
                    <MoneyInput
                      id={`assigned-${c.categoryId}`}
                      className="rounded-control w-28 text-right font-mono"
                      value={drafts[c.categoryId] ?? c.assigned}
                      disabled={savingId === c.categoryId}
                      onValueChange={(v) => setDrafts((prev) => ({ ...prev, [c.categoryId]: v }))}
                      onBlur={() => saveAssigned(c)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                        if (e.key === 'Escape') {
                          setDrafts((prev) => withoutKey(prev, c.categoryId));
                        }
                      }}
                    />
                  </div>
                  {/* Mobile: Spent and Left share the row under the name. Desktop
                      flattens this wrapper so each lands in its own column. */}
                  <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:contents">
                    <div className="text-ink-muted font-mono text-sm tabular-nums sm:text-right">
                      <Link
                        href={zeroBasedCategoryHref(month, c.categoryId)}
                        aria-label={`Spent ${formatMoney(c.activity)}, view ${c.categoryName} transactions`}
                        className="hover:text-iris relative underline underline-offset-3 after:absolute after:-inset-3 lg:after:-inset-1"
                      >
                        <span className="sm:hidden">Spent </span>
                        {formatMoney(c.activity)}
                      </Link>
                    </div>
                    <div className="ml-auto flex items-center justify-end gap-2 sm:contents">
                      {/* no column headers on mobile, and Left matches Assigned
                          until something is spent or carried in */}
                      <span className="text-ink-muted font-mono text-sm sm:hidden">Left</span>
                      {/* Mobile: the pill is the Move/Cover button, which keeps the
                          row short. Desktop keeps a plain pill plus its own column. */}
                      <button
                        type="button"
                        onClick={() => openMove(c)}
                        aria-label={`${overspent ? 'Cover' : 'Move money from'} ${c.categoryName}, ${formatMoney(c.available)} left`}
                        className={cn(
                          pillClass,
                          'relative inline-flex min-h-8 items-center gap-1.5 after:absolute after:-inset-1.5 sm:hidden',
                        )}
                      >
                        {formatMoney(c.available)}
                        <ArrowRightLeft size={13} aria-hidden="true" />
                      </button>
                      <span
                        data-testid="zbb-available"
                        className={cn(pillClass, 'hidden justify-self-end sm:inline-block')}
                      >
                        {formatMoney(c.available)}
                      </span>
                      <span className="hidden justify-self-end sm:block">
                        <RowAction
                          icon={ArrowRightLeft}
                          danger={overspent}
                          onClick={() => openMove(c)}
                        >
                          {overspent ? 'Cover' : 'Move'}
                        </RowAction>
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="text-ink-muted mt-3 text-xs leading-snug">
        A target is how much a category should have to spend each month. It&apos;s the same number
        as the category&apos;s spending limit, so it carries into later months until you change it.
      </p>

      <ResponsiveDialog
        open={targetEdit !== null}
        onClose={closeTarget}
        title={targetEdit ? `Target for ${targetEdit.category.categoryName}` : 'Target'}
      >
        {targetEdit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveTarget(false);
            }}
            className="flex flex-col gap-3"
          >
            <div>
              <Label htmlFor="target-amount">Monthly target</Label>
              <MoneyInput
                id="target-amount"
                className="font-mono"
                autoFocus
                value={targetEdit.amount}
                onValueChange={(v) => setTargetEdit({ ...targetEdit, amount: v })}
                required
              />
              <p className="text-ink-muted mt-1 text-xs">
                Applies from {monthLabel(month)} onward. Earlier months keep their target.
              </p>
            </div>
            {targetEdit.category.targetMonth !== null &&
              targetEdit.category.targetMonth < month && (
                <p className="text-ink-muted text-xs">
                  This target was set in {monthLabel(targetEdit.category.targetMonth)}. Removing it
                  clears it from then onward, including earlier months.
                </p>
              )}
            {targetError && <FormError>{targetError}</FormError>}
            <div className="flex gap-2.5">
              {targetEdit.category.targetBudgetId && (
                <Button
                  type="button"
                  variant="danger"
                  disabled={targetPending}
                  onClick={() => saveTarget(true)}
                  title={`Clears the target from ${monthLabel(targetEdit.category.targetMonth ?? month)} onward`}
                >
                  Remove
                </Button>
              )}
              <Button type="submit" icon={Check} loading={targetPending} className="flex-1">
                Save target
              </Button>
            </div>
          </form>
        )}
      </ResponsiveDialog>

      <ResponsiveDialog open={move !== null} onClose={closeMove} title="Move money">
        {move && (
          <form onSubmit={submitMove} className="flex flex-col gap-3">
            <div>
              <Label htmlFor="move-from">From</Label>
              <Select
                id="move-from"
                value={move.fromCategoryId}
                onChange={(e) => setMove({ ...move, fromCategoryId: e.target.value })}
                required
              >
                <option value="" disabled>
                  Pick a category
                </option>
                <option value={READY_TO_ASSIGN}>Ready to Assign ({formatMoney(ready)})</option>
                {categories.map((c) => (
                  <option key={c.categoryId} value={c.categoryId}>
                    {c.categoryName} ({formatMoney(c.available)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="move-to">To</Label>
              <Select
                id="move-to"
                value={move.toCategoryId}
                onChange={(e) => setMove({ ...move, toCategoryId: e.target.value })}
                required
              >
                <option value="" disabled>
                  Pick a category
                </option>
                <option value={READY_TO_ASSIGN}>Ready to Assign ({formatMoney(ready)})</option>
                {categories.map((c) => (
                  <option key={c.categoryId} value={c.categoryId}>
                    {c.categoryName} ({formatMoney(c.available)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="move-amount">Amount</Label>
              <MoneyInput
                id="move-amount"
                className="font-mono"
                value={move.amount}
                onValueChange={(v) => setMove({ ...move, amount: v })}
                required
              />
            </div>
            {moveError && <FormError>{moveError}</FormError>}
            <Button type="submit" icon={Check} loading={movePending}>
              Move money
            </Button>
          </form>
        )}
      </ResponsiveDialog>
    </div>
  );
};
