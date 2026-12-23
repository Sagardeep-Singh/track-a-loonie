'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, m } from 'framer-motion';
import { CheckCheck, SkipForward } from 'lucide-react';
import { patchJSON, postJSON, type ApiResult } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { choiceClass, TAB_TRACK, tabClass } from '@/lib/ui/choice';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { FormError, Select } from '@/components/ui/field';
import { Toast } from '@/components/ui/toast';
import { listItemMotion } from '@/lib/motion/tokens';
import { SuggestAiButton } from '@/components/categorize/suggest-ai-button';
import type { CategorizeProgress, CategorizeQueueRow } from '@/lib/services/categorize';
import type { FrontendCategory } from '@/lib/services/categories';
import type { FrontendAiSettings } from '@/lib/services/aiSettings';
import type { AiSuggestion } from '@/lib/services/aiCategorize';

/** One card in the list: every waiting transaction of a payee, or a single one. */
type PayeeGroup = {
  payee: string;
  rows: CategorizeQueueRow[];
  totalAmount: number;
  meta: string;
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
  why: string | null;
};

const patchCategory = (id: string, categoryId: string | null): Promise<ApiResult<unknown>> =>
  patchJSON(`/api/transactions/${id}`, { categoryId });

const toGroup = (rows: CategorizeQueueRow[]): PayeeGroup => ({
  payee: rows[0].payee,
  rows,
  // signed, so a payee mixing refunds and charges nets out
  totalAmount: rows.reduce((sum, r) => sum + (r.type === 'INCOME' ? 1 : -1) * Number(r.amount), 0),
  meta: rows[0].meta,
  suggestedCategoryId: rows[0].suggestedCategoryId,
  suggestedCategoryName: rows[0].suggestedCategoryName,
  why: rows[0].why,
});

const plural = (n: number): string => (n === 1 ? '' : 's');

const skipTransaction = (id: string): Promise<ApiResult<unknown>> =>
  postJSON(`/api/transactions/${id}/skip`);

/** Result of a suggest call, shown inline next to the triggering row/card —
 * matching the `matchResult` precedent in transactions-view.tsx rather than a
 * Toast, since it belongs to one row, not to the page. `alert` for a real
 * failure, `status` for the informational "no confident match". */
type AiRowResult = { message: string; tone: 'alert' | 'status' };

export const CategorizeView = ({
  initialQueue,
  categories,
  progress,
  quickPicks,
  aiSettings,
}: {
  initialQueue: CategorizeQueueRow[];
  categories: FrontendCategory[];
  progress: CategorizeProgress;
  /** the user's most used categories, offered as one-tap buttons */
  quickPicks: string[];
  aiSettings: FrontendAiSettings;
}): React.ReactElement => {
  const router = useRouter();
  const [queue, setQueue] = useState(initialQueue);
  const [reviewOne, setReviewOne] = useState(false);
  // Per-row, so saving one transaction doesn't lock or spin every other
  // row's controls. "Accept all" has its own flag for its button.
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const [acceptingAll, setAcceptingAll] = useState(false);
  const [toast, setToast] = useState<{ message: string; undo: () => void } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Renders in pages: a payee-per-card list has no natural cap, and a large
  // uncategorized backlog (many one-off, never-repeating payees) can mean
  // hundreds of groups — rendering them all at once is what made the page
  // unresponsive during testing.
  const GROUP_PAGE_SIZE = 60;
  const [visibleGroupCount, setVisibleGroupCount] = useState(GROUP_PAGE_SIZE);

  // AI suggestions land here first, by transaction id — they are never applied
  // automatically. Accepting one goes through the same explicit category-set
  // action a rule suggestion does.
  const [aiSuggestions, setAiSuggestions] = useState<Record<string, string>>({});
  const [suggestingId, setSuggestingId] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<Record<string, AiRowResult>>({});
  const [dailyCapHit, setDailyCapHit] = useState<string | null>(null);

  // No key, no button at all — rather than a disabled one with a hint. A
  // permanently-inert control in every queue row is noise for the (majority)
  // case of a user who has not opted into BYOK. The daily cap is different: it
  // is temporary and the user needs to know why the button stopped working.
  const showSuggest = aiSettings.available && aiSettings.configured;

  const suggestAi = async (transactionId: string): Promise<void> => {
    setSuggestingId(transactionId);
    setAiResults((r) => {
      const next = { ...r };
      delete next[transactionId];
      return next;
    });
    try {
      const response = await postJSON<AiSuggestion>('/api/categorize/suggest-ai', {
        transactionId,
      });

      if (!response.ok) {
        const message = response.error ?? 'Could not get a suggestion. Try again in a moment.';
        setAiResults((r) => ({ ...r, [transactionId]: { message, tone: 'alert' } }));
        // The daily cap is the one failure that stays true for the rest of the
        // day, so it disables every other Suggest button too.
        if (response.status === 429 && message.includes("today's limit")) {
          setDailyCapHit(message);
        }
        return;
      }

      const body = response.data;
      if (body.outcome === 'match') {
        setAiSuggestions((s) => ({ ...s, [transactionId]: body.categoryId }));
        return;
      }
      setAiResults((r) => ({
        ...r,
        [transactionId]: {
          message: 'No confident match. Pick a category yourself.',
          tone: 'status',
        },
      }));
    } finally {
      setSuggestingId(null);
    }
  };

  /** Rendered only for rows no rule matched — AI is for the leftovers, and the
   * server refuses a rule-matched row anyway. */
  const renderSuggest = (transactionId: string): React.ReactElement | null =>
    showSuggest ? (
      <SuggestAiButton
        state={suggestingId === transactionId ? 'loading' : 'idle'}
        disabledReason={dailyCapHit}
        onClick={() => void suggestAi(transactionId)}
      />
    ) : null;

  const renderAiResult = (transactionId: string): React.ReactElement | null => {
    const result = aiResults[transactionId];
    if (!result) return null;
    return (
      <p
        role={result.tone}
        className={cn(
          'mt-2 rounded-lg px-3 py-2 text-xs',
          result.tone === 'alert' ? 'bg-rose-soft text-rose' : 'border-line text-ink-muted border',
        )}
      >
        {result.message}
      </p>
    );
  };

  const matched = queue.filter((r) => r.suggestedCategoryId);

  // Grouped by payee for the batch-review default: rule-matched groups (a
  // one-tap win) sort first, then largest groups first within each bucket.
  const payeeGroups = useMemo<PayeeGroup[]>(() => {
    const map = new Map<string, CategorizeQueueRow[]>();
    for (const row of queue) {
      if (!map.has(row.payee)) map.set(row.payee, []);
      map.get(row.payee)!.push(row);
    }
    return Array.from(map.values())
      .map(toGroup)
      .sort((a, b) => {
        const aMatched = a.suggestedCategoryId ? 0 : 1;
        const bMatched = b.suggestedCategoryId ? 0 : 1;
        return aMatched !== bMatched ? aMatched - bMatched : b.rows.length - a.rows.length;
      });
  }, [queue]);

  const progressPct =
    progress.totalCount > 0
      ? Math.round((progress.categorizedCount / progress.totalCount) * 100)
      : 0;

  const setRowsPending = (ids: string[], isPending: boolean): void => {
    setPendingIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (isPending) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  /** Saves one category per row, then drops the saved rows and offers an undo. */
  const applyCategories = async (
    choices: { row: CategorizeQueueRow; categoryId: string }[],
    message: (count: number) => string,
  ): Promise<void> => {
    const ids = choices.map((c) => c.row.id);
    setError(null);
    setRowsPending(ids, true);
    const results = await Promise.all(choices.map((c) => patchCategory(c.row.id, c.categoryId)));
    setRowsPending(ids, false);

    const saved = choices.filter((_, i) => results[i].ok).map((c) => c.row);
    const failed = choices.length - saved.length;
    if (failed > 0) {
      setError(`Could not save ${failed} transaction${plural(failed)}. Try again.`);
    }
    if (saved.length === 0) return;

    const savedIds = new Set(saved.map((r) => r.id));
    setQueue((q) => q.filter((r) => !savedIds.has(r.id)));
    router.refresh();
    setToast({
      message: message(saved.length),
      undo: () => {
        void Promise.all(saved.map((r) => patchCategory(r.id, null))).then(() => {
          setQueue((q) => [...saved, ...q]);
          router.refresh();
        });
        setToast(null);
      },
    });
  };

  const confirmGroup = (group: PayeeGroup, categoryId: string): Promise<void> => {
    const name = categories.find((c) => c.id === categoryId)?.name ?? 'that category';
    return applyCategories(
      group.rows.map((row) => ({ row, categoryId })),
      (count) => `Put ${count} transaction${plural(count)} in ${name}`,
    );
  };

  const skip = async (row: CategorizeQueueRow): Promise<void> => {
    setError(null);
    setRowsPending([row.id], true);
    const res = await skipTransaction(row.id);
    setRowsPending([row.id], false);
    if (!res.ok) {
      setError('Could not skip that transaction. Try again.');
      return;
    }
    setQueue((q) => q.filter((r) => r.id !== row.id));
    router.refresh();
  };

  const acceptAll = async (): Promise<void> => {
    setAcceptingAll(true);
    await applyCategories(
      matched.map((row) => ({ row, categoryId: row.suggestedCategoryId! })),
      (count) => `Categorized ${count} transaction${plural(count)}`,
    );
    setAcceptingAll(false);
  };

  const groups = reviewOne ? queue.map((row) => toGroup([row])) : payeeGroups;
  const quickCategories = quickPicks
    .map((id) => categories.find((c) => c.id === id))
    .filter((c) => c !== undefined);

  if (queue.length === 0) {
    return (
      <div className="mt-6">
        {progress.totalCount === 0 ? (
          <EmptyState
            title="Nothing to categorize yet"
            description="Import a CSV from your bank and the transactions that need a category line up here."
            action={<ButtonLink href="/import">Import CSV</ButtonLink>}
          />
        ) : (
          <EmptyState
            title="Nothing left to categorize"
            description="New transactions that need a category will show up here."
          />
        )}
        <AnimatePresence>
          {toast && (
            <Toast message={toast.message} onUndo={toast.undo} onDismiss={() => setToast(null)} />
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={cn(TAB_TRACK, 'w-full sm:w-auto')}>
          <button
            type="button"
            aria-pressed={!reviewOne}
            onClick={() => setReviewOne(false)}
            className={cn(tabClass(!reviewOne), 'flex-1')}
          >
            By payee ({payeeGroups.length})
          </button>
          <button
            type="button"
            aria-pressed={reviewOne}
            onClick={() => setReviewOne(true)}
            className={cn(tabClass(reviewOne), 'flex-1')}
          >
            One by one ({queue.length})
          </button>
        </div>
        {matched.length > 1 && (
          <Button type="button" onClick={acceptAll} icon={CheckCheck} loading={acceptingAll}>
            Accept all {matched.length} rule matches
          </Button>
        )}
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2 text-xs">
        <span className="text-ink-muted">
          {progress.categorizedCount} of {progress.totalCount} categorized
        </span>
        <span className="font-money">{progressPct}%</span>
      </div>
      <div className="bg-paper-sunk mt-1.5 h-1.5 overflow-hidden rounded-full">
        <div
          className="bg-sky h-full rounded-full transition-[width]"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {error && <FormError className="mt-4">{error}</FormError>}

      <div className="relative mt-5 flex flex-col gap-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {groups.slice(0, visibleGroupCount).map((group) => {
            const [first] = group.rows;
            const count = group.rows.length;
            const pending = group.rows.some((r) => pendingIds.has(r.id));
            // a rule's suggestion wins; an AI one is asked for by the user
            const aiChoice = aiSuggestions[first.id] ?? null;
            const suggestedId = group.suggestedCategoryId ?? aiChoice;
            const suggestedName =
              group.suggestedCategoryName ?? categories.find((c) => c.id === aiChoice)?.name;
            return (
              <m.div
                key={reviewOne ? first.id : group.payee}
                {...listItemMotion}
                data-testid={reviewOne ? 'categorize-row' : 'payee-group-card'}
                className="bg-paper-raised rounded-card p-4 lg:px-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold">{group.payee}</h2>
                    <p className="text-ink-muted mt-0.5 text-xs">
                      {count > 1 && `${count} transactions, latest from `}
                      {group.meta}
                    </p>
                  </div>
                  <Money
                    value={group.totalAmount}
                    tone={group.totalAmount > 0 ? 'income' : 'expense'}
                    className="shrink-0 text-base font-medium"
                  />
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  {suggestedId ? (
                    <Button
                      type="button"
                      variant="suggest"
                      loading={pending}
                      onClick={() => void confirmGroup(group, suggestedId)}
                    >
                      Put {count > 1 && `all ${count} `}in {suggestedName}
                    </Button>
                  ) : (
                    quickCategories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        disabled={pending}
                        onClick={() => void confirmGroup(group, c.id)}
                        className={choiceClass(false)}
                      >
                        {c.name}
                      </button>
                    ))
                  )}
                  <div className="min-w-40 flex-1 sm:w-52 sm:flex-none">
                    <Select
                      aria-label={`Category for ${group.payee}`}
                      disabled={pending}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) void confirmGroup(group, e.target.value);
                      }}
                    >
                      <option value="" disabled>
                        {suggestedId || quickCategories.length > 0
                          ? 'Another category'
                          : 'Choose a category'}
                      </option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {!suggestedId && renderSuggest(first.id)}
                  {count > 1 ? (
                    <Button type="button" variant="ghost" onClick={() => setReviewOne(true)}>
                      Review one by one
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      icon={SkipForward}
                      disabled={pending}
                      onClick={() => void skip(first)}
                    >
                      Skip
                    </Button>
                  )}
                </div>
                {suggestedId && (
                  <p className="text-ink-muted mt-2.5 text-xs">
                    {group.why ?? 'Suggested by AI. Nothing is saved until you accept it.'}
                  </p>
                )}
                {renderAiResult(first.id)}
              </m.div>
            );
          })}
        </AnimatePresence>
        {visibleGroupCount < groups.length && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setVisibleGroupCount((n) => n + GROUP_PAGE_SIZE)}
          >
            Show {Math.min(GROUP_PAGE_SIZE, groups.length - visibleGroupCount)} more of{' '}
            {groups.length - visibleGroupCount} remaining
          </Button>
        )}
      </div>

      <AnimatePresence>
        {toast && (
          <Toast message={toast.message} onUndo={toast.undo} onDismiss={() => setToast(null)} />
        )}
      </AnimatePresence>
    </div>
  );
};
