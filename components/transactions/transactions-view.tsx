'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, m } from 'framer-motion';
import {
  ArrowLeftRight,
  CalendarRange,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { Drawer } from '@/components/ui/drawer';
import { Button, ButtonLink } from '@/components/ui/button';
import { CategoryChip } from '@/components/ui/category-chip';
import { EmptyState } from '@/components/ui/empty-state';
import { FormError } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Money } from '@/components/ui/money';
import { TransactionBadges } from '@/components/transactions/transaction-badges';
import { TransactionTotals } from '@/components/transactions/transaction-totals';
import { TransactionForm } from '@/components/transactions/transaction-form';
import { ReimbursedExpensesList } from '@/components/transactions/reimbursed-expenses-list';
import { MobileActionBar } from '@/components/nav/mobile-action-bar';
import { TransactionFiltersDialog } from '@/components/transactions/transaction-filters-dialog';
import { MatchTransfersDialog } from '@/components/transactions/match-transfers-dialog';
import { StatementPicker } from '@/components/transactions/period-picker';
import { usePlan } from '@/components/billing/plan-provider';
import { deleteJSON, getJSON, postJSON, type ApiFailure } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { TAB_TRACK, tabClass } from '@/lib/ui/choice';
import { listItemMotion } from '@/lib/motion/tokens';
import { useAnimateListChange } from '@/lib/motion/use-animate-list-change';
import {
  countActiveFilterGroups,
  needsCategory,
  parseTransactionFilters,
  transactionFiltersToSearchParams,
  type TransactionFilters,
} from '@/lib/transactions/transaction-filters';
import {
  includeInTotals,
  type TotalsInclusion,
  type TransactionSummary,
} from '@/lib/transactions/transaction-summary';
import {
  transactionsPageSearchParams,
  transactionsPageUrl,
} from '@/lib/transactions/transactions-page-query';
import type { FrontendAccount } from '@/lib/services/accounts';
import type { FrontendCategory } from '@/lib/services/categories';
import type { FrontendTransaction } from '@/lib/services/transactions';
import type { TransactionsPageResult } from '@/lib/services/transactionsPage';
import { formatDay, formatMoney } from '@/lib/format';

const toCents = (value: string | number): number => Math.round(Number(value) * 100);

/** The quick pills are shortcuts into the same `type` / `uncategorizedOnly`
 * filters the dialog edits, so the two can never disagree. A combination the
 * pills can't express (set from the dialog) leaves no pill highlighted. */
/** Mobile pills: presets of the `type`/`uncategorizedOnly` filters. */
type QuickFilter = 'all' | 'uncategorized' | 'spending' | 'income';

const QUICK_FILTERS: Record<QuickFilter, Pick<TransactionFilters, 'type' | 'uncategorizedOnly'>> = {
  all: { type: null, uncategorizedOnly: false },
  uncategorized: { type: null, uncategorizedOnly: true },
  spending: { type: 'EXPENSE', uncategorizedOnly: false },
  income: { type: 'INCOME', uncategorizedOnly: false },
};

const activeQuickFilter = (filters: TransactionFilters): QuickFilter | null =>
  (Object.keys(QUICK_FILTERS) as QuickFilter[]).find(
    (key) =>
      QUICK_FILTERS[key].type === filters.type &&
      QUICK_FILTERS[key].uncategorizedOnly === filters.uncategorizedOnly,
  ) ?? null;

const toTotals = (
  summary: TransactionsPageResult['summary'],
  count: number,
): TransactionSummary => ({
  count,
  credit: Number(summary.credit),
  debit: Number(summary.debit),
  net: Number(summary.net),
  transfers: Number(summary.transfers),
  transfersIncome: Number(summary.transfersIncome),
  reimbursementIncome: Number(summary.reimbursementIncome),
});

/** Groups by UTC day; a page that lands mid-day appends to the existing group. */
const groupByDay = (list: FrontendTransaction[]): [string, FrontendTransaction[]][] => {
  const groups = new Map<string, FrontendTransaction[]>();
  for (const t of list) {
    const key = t.date.slice(0, 10);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }
  return Array.from(groups.entries());
};

/** A 400 must not be retried as-is; `network` errors retry the same request. */
type FetchErrorKind = 'invalid-request' | 'network';
const classifyFailure = (res: ApiFailure): FetchErrorKind =>
  res.status === 400 ? 'invalid-request' : 'network';

type Tree = 'desktop' | 'mobile';

const plural = (n: number): string => (n === 1 ? '' : 's');

/** Scope part of a request key (`<scope query>#<reloadNonce>`). */
const scopeOf = (requestKey: string): string => requestKey.slice(0, requestKey.lastIndexOf('#'));

export const TransactionsView = ({
  initialPage,
  initialRequestKey,
  accounts,
  categories,
}: {
  initialPage: TransactionsPageResult;
  initialRequestKey: string;
  accounts: FrontendAccount[];
  categories: FrontendCategory[];
}): React.ReactElement => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [dialogKey, setDialogKey] = useState(0);
  const [open, setOpen] = useState(false);
  const [drawerKey, setDrawerKey] = useState(0);
  // `?tx=<id>` opens that row's drawer; the link is scoped to its day, so it's on page 1.
  const [detail, setDetail] = useState<FrontendTransaction | null>(() => {
    const id = searchParams.get('tx');
    return id ? (initialPage.rows.find((t) => t.id === id) ?? null) : null;
  });
  // Separate from `detail` so the drawer keeps showing the transaction while
  // it animates closed, instead of emptying out mid-exit.
  const [detailOpen, setDetailOpen] = useState(() => detail !== null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [matchPending, setMatchPending] = useState(false);
  const [matchResult, setMatchResult] = useState<string | null>(null);
  const [mobileSearch, setMobileSearch] = useState('');
  const [filtersDialogOpen, setFiltersDialogOpen] = useState(false);
  const [filtersDialogKey, setFiltersDialogKey] = useState(0);
  const [matchDialogOpen, setMatchDialogOpen] = useState(false);
  const [inclusion, setInclusion] = useState<TotalsInclusion>({ transfers: false });
  const [matchDialogKey, setMatchDialogKey] = useState(0);

  // Loaded pages for `pagesKey`. Key = `<scope query>#<reloadNonce>`; mutations bump the nonce.
  const [pages, setPages] = useState<TransactionsPageResult[]>([initialPage]);
  const [pagesKey, setPagesKey] = useState(`${initialRequestKey}#0`);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [scopeError, setScopeError] = useState<{ key: string; kind: FetchErrorKind } | null>(null);
  const [scopeRetry, setScopeRetry] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<FetchErrorKind | null>(null);
  const [announcements, setAnnouncements] = useState<Record<Tree, string>>({
    desktop: '',
    mobile: '',
  });
  const pagesKeyRef = useRef(pagesKey);
  const desktopListRef = useRef<HTMLDivElement>(null);
  const mobileListRef = useRef<HTMLDivElement>(null);
  const desktopStatusRef = useRef<HTMLParagraphElement>(null);
  const mobileStatusRef = useRef<HTMLParagraphElement>(null);
  const desktopLoadMoreRef = useRef<HTMLDivElement>(null);
  const mobileLoadMoreRef = useRef<HTMLDivElement>(null);

  // The SSR page is adopted on mount; the client fetches after that. A server
  // re-render with the same scope but a changed page 1 means a mutation elsewhere
  // called `router.refresh()`, so refetch. Identical or new-scope re-renders are ignored.
  const [ssrSeen, setSsrSeen] = useState(() => ({
    page: initialPage,
    key: initialRequestKey,
    signature: JSON.stringify(initialPage),
  }));
  if (initialPage !== ssrSeen.page) {
    const signature = JSON.stringify(initialPage);
    setSsrSeen({ page: initialPage, key: initialRequestKey, signature });
    if (initialRequestKey === ssrSeen.key && signature !== ssrSeen.signature) {
      setReloadNonce((n) => n + 1);
    }
  }

  // The URL is the source of truth for every filter except the payee search
  // box (below) — re-derived on every searchParams change rather than
  // mirrored into separate component state, so there's one place filter
  // state can drift from the URL: nowhere.
  const filters = useMemo(() => parseTransactionFilters(searchParams), [searchParams]);
  const activeFilterCount = countActiveFilterGroups(filters);

  // Payee search settles after 300ms, then goes into the request and the URL.
  const [payeeDraft, setPayeeDraft] = useState(filters.payee);
  const [settledPayee, setSettledPayee] = useState(filters.payee);
  // Re-seeds `payeeDraft` when `filters.payee` changes from outside this
  // input (the filters dialog's "Reset", browser back/forward, a pasted
  // URL) — adjusted during render, React's documented pattern for syncing
  // state to a prop change, rather than in an effect (which would commit
  // the stale draft for one extra frame first).
  const [payeeSyncedFrom, setPayeeSyncedFrom] = useState(filters.payee);
  // Payee values we pushed to the URL that it hasn't reflected yet. Their echo
  // must not overwrite what the user has typed since. A queue, since several can be in flight.
  const [pendingPayeePushes, setPendingPayeePushes] = useState<string[]>([]);
  if (filters.payee !== payeeSyncedFrom) {
    setPayeeSyncedFrom(filters.payee);
    const echoAt = pendingPayeePushes.indexOf(filters.payee);
    if (echoAt >= 0) {
      setPendingPayeePushes(pendingPayeePushes.slice(echoAt + 1));
    } else {
      setPayeeDraft(filters.payee);
      setSettledPayee(filters.payee);
      setPendingPayeePushes([]);
    }
  }
  // The URL's payee once our pending pushes land; the debounce compares against this.
  const payeeUrlTargetRef = useRef(filters.payee);
  useEffect(() => {
    if (pendingPayeePushes.length === 0) payeeUrlTargetRef.current = filters.payee;
  }, [filters.payee, pendingPayeePushes]);

  // History API, not `router.replace`: the view fetches its own page, so a server render is wasted.
  const pushFilters = useCallback(
    (next: TransactionFilters): void => {
      const query = transactionFiltersToSearchParams(next).toString();
      window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
    },
    [pathname],
  );

  useEffect(() => {
    if (payeeDraft === settledPayee) return;
    const timeout = setTimeout(() => {
      setSettledPayee(payeeDraft);
      if (payeeDraft === payeeUrlTargetRef.current) return;
      payeeUrlTargetRef.current = payeeDraft;
      setPendingPayeePushes((pushes) => [...pushes, payeeDraft]);
      pushFilters({ ...filters, payee: payeeDraft });
    }, 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run on payeeDraft changes; `filters`/`pushFilters` reacting here would restart the debounce on every unrelated filter change
  }, [payeeDraft]);

  // Same 300ms settle for mobile search.
  const [settledMobileSearch, setSettledMobileSearch] = useState('');
  useEffect(() => {
    if (mobileSearch === settledMobileSearch) return;
    const timeout = setTimeout(() => setSettledMobileSearch(mobileSearch), 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce keystrokes only; the settled value changing must not restart it
  }, [mobileSearch]);

  const selectedAccountId = filters.accountIds.length === 1 ? filters.accountIds[0] : null;
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const isCreditCard = selectedAccount?.type === 'CREDIT_CARD';
  const statementCycles = usePlan().entitlements.features.statementCycles;
  const quickFilter = activeQuickFilter(filters);

  const openFiltersDialog = (): void => {
    setFiltersDialogKey((k) => k + 1);
    setFiltersDialogOpen(true);
  };

  const openCreate = (): void => {
    setDialogKey((k) => k + 1);
    setOpen(true);
  };

  const openDetail = (tx: FrontendTransaction): void => {
    setDetail(tx);
    setDetailOpen(true);
    setDrawerKey((k) => k + 1);
  };

  // Drops `?tx=` on close so a refresh or back navigation doesn't reopen it.
  const closeDetail = (): void => {
    setDetailOpen(false);
    const params = new URLSearchParams(window.location.search);
    if (!params.has('tx')) return;
    params.delete('tx');
    const query = params.toString();
    window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
  };

  const handleDelete = async (id: string): Promise<void> => {
    setDeletePending(true);
    await deleteJSON(`/api/transactions/${id}`);
    setDeletePending(false);
    setConfirmDeleteId(null);
    closeDetail();
    setReloadNonce((n) => n + 1);
    router.refresh();
  };

  const openMatchDialog = (): void => {
    setMatchDialogKey((k) => k + 1);
    setMatchDialogOpen(true);
  };

  const handleMatchTransfers = async (range: { from: Date; to: Date }): Promise<void> => {
    setMatchPending(true);
    setMatchResult(null);
    const res = await postJSON<{ matched: number }>('/api/transactions/match-transfers', range);
    setMatchPending(false);
    if (!res.ok) {
      setMatchResult('Could not match transfers. Try again.');
      return;
    }
    setMatchDialogOpen(false);
    const data = res.data;
    setMatchResult(
      data.matched === 0
        ? 'No new transfer pairs found.'
        : `Matched ${data.matched} transfer pair${data.matched === 1 ? '' : 's'}.`,
    );
    setReloadNonce((n) => n + 1);
    router.refresh();
  };

  const scopeKey = useMemo(
    () =>
      transactionsPageSearchParams({
        filters: { ...filters, payee: settledPayee },
        mobileSearch: settledMobileSearch,
      }).toString(),
    [filters, settledPayee, settledMobileSearch],
  );
  const requestKey = `${scopeKey}#${reloadNonce}`;
  // Page 1 for the current key is loading; old rows stay, dimmed.
  const pending = requestKey !== pagesKey && scopeError?.key !== requestKey;
  const currentScopeError = scopeError?.key === requestKey ? scopeError.kind : null;

  // A `?tx=` that arrives after mount (a link from another drawer) opens that
  // row once its page has loaded. The initial value is handled by `detail`'s initializer.
  const txParam = searchParams.get('tx');
  const [txSyncedFrom, setTxSyncedFrom] = useState(txParam);
  const [pendingTxId, setPendingTxId] = useState<string | null>(null);
  if (txParam !== txSyncedFrom) {
    setTxSyncedFrom(txParam);
    setPendingTxId(txParam);
  }
  if (pendingTxId && !pending) {
    setPendingTxId(null);
    const row = pages.flatMap((p) => p.rows).find((t) => t.id === pendingTxId);
    if (row) {
      setDetail(row);
      setDetailOpen(true);
      setDrawerKey((k) => k + 1);
    }
  }

  useEffect(() => {
    pagesKeyRef.current = pagesKey;
  }, [pagesKey]);

  // A new request key fetches page 1 and replaces `pages`; stale responses are dropped.
  useEffect(() => {
    if (requestKey === pagesKey) return;
    const key = requestKey;
    const scopeChanged = scopeOf(key) !== scopeOf(pagesKey);
    const controller = new AbortController();
    void getJSON<TransactionsPageResult>(transactionsPageUrl(scopeOf(key)), {
      signal: controller.signal,
    }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setScopeError({ key, kind: classifyFailure(res) });
        return;
      }
      const page = res.data;
      setPages([page]);
      setPagesKey(key);
      setScopeError(null);
      setMoreError(null);
      setAnnouncements({
        desktop: `${page.rows.length} of ${page.desktopCount} shown.`,
        mobile: `${page.rows.length} of ${page.totalCount} shown.`,
      });
      if (scopeChanged) {
        // scroll to the top only if it's already scrolled past
        for (const el of [desktopListRef.current, mobileListRef.current]) {
          if (el && el.offsetParent !== null && el.getBoundingClientRect().top < 0) {
            el.scrollIntoView({ block: 'start' });
          }
        }
      }
    });
    return () => controller.abort();
    // `scopeRetry` lets "Try again" re-run the same key
  }, [requestKey, pagesKey, scopeRetry]);

  const retryScope = (): void => {
    setScopeError(null);
    setScopeRetry((n) => n + 1);
  };

  const lastPage = pages[pages.length - 1];
  const canLoadMore = !pending && requestKey === pagesKey && lastPage.hasMore;

  const loadMore = async (tree: Tree): Promise<void> => {
    if (moreError === 'invalid-request') {
      // cursor rejected: restart from page 1
      setMoreError(null);
      setReloadNonce((n) => n + 1);
      return;
    }
    const key = pagesKey;
    const cursor = lastPage.nextCursor;
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    const res = await getJSON<TransactionsPageResult>(transactionsPageUrl(scopeOf(key), cursor));
    setLoadingMore(false);
    if (pagesKeyRef.current !== key) return; // the scope moved on while this was in flight
    if (!res.ok) {
      setMoreError(classifyFailure(res));
      return;
    }
    const page = res.data;
    const rendered = pages.reduce((n, p) => n + p.rows.length, 0) + page.rows.length;
    setPages((prev) => [...prev, page]);
    const message = (count: number): string =>
      `Loaded ${page.rows.length} more transaction${plural(page.rows.length)}. ${rendered} of ${count} shown.`;
    setAnnouncements({
      desktop: message(pages[0].desktopCount),
      mobile: message(pages[0].totalCount),
    });
    // When the button unmounts, move focus to the status line instead of <body>.
    requestAnimationFrame(() => {
      const row = tree === 'desktop' ? desktopLoadMoreRef.current : mobileLoadMoreRef.current;
      const status = tree === 'desktop' ? desktopStatusRef.current : mobileStatusRef.current;
      if (page.hasMore) row?.querySelector('button')?.focus();
      else status?.focus();
    });
  };

  const { summary, mobileSummary, desktopCount, totalCount, uncategorizedCount, budgetComparison } =
    pages[0];

  // Only depends on `pages`, so typing doesn't rebuild it.
  const { rows, dayTotals, runningBalance, days } = useMemo(() => {
    // Each page's day totals are full-day, so later pages overwrite.
    const dayTotals = new Map<string, number>();
    for (const page of pages) {
      for (const d of page.dayTotals) dayTotals.set(d.day, Number(d.total));
    }

    // Walk each page oldest-first from its server opening balance, in cents.
    const runningBalance = new Map<string, number>();
    for (const page of pages) {
      let cents = toCents(page.runningBalanceStart);
      for (let i = page.rows.length - 1; i >= 0; i--) {
        const t = page.rows[i];
        cents += t.type === 'INCOME' ? toCents(t.amount) : -toCents(t.amount);
        runningBalance.set(t.id, cents / 100);
      }
    }

    const rows = pages.flatMap((p) => p.rows);
    return { rows, dayTotals, runningBalance, days: groupByDay(rows) };
  }, [pages]);

  // A delete or a single edit animates; pagination, filters and search swap
  // rows instantly.
  const animateRows = useAnimateListChange(rows.map((t) => t.id));
  const rowMotion = {
    ...listItemMotion,
    layout: animateRows ? listItemMotion.layout : false,
    initial: animateRows ? listItemMotion.initial : false,
  } as const;

  const renderLoadMore = (tree: Tree): React.ReactElement => (
    <div
      ref={tree === 'desktop' ? desktopLoadMoreRef : mobileLoadMoreRef}
      className={tree === 'desktop' ? 'mt-5.5 flex flex-col items-center gap-2' : 'mt-5'}
    >
      {canLoadMore && (
        <>
          <Button
            type="button"
            variant="secondary"
            loading={loadingMore}
            onClick={() => void loadMore(tree)}
            className={tree === 'mobile' ? 'w-full py-3' : undefined}
          >
            {moreError ? 'Try again' : 'Load more'}
          </Button>
          {moreError && (
            <FormError className="mt-2 text-center">
              Couldn&apos;t load more transactions. Try again.
            </FormError>
          )}
        </>
      )}
      <p
        ref={tree === 'desktop' ? desktopStatusRef : mobileStatusRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        data-testid={`transactions-load-status-${tree}`}
        className="sr-only"
      >
        {announcements[tree]}
      </p>
    </div>
  );

  const renderScopeError = (): React.ReactElement | null =>
    currentScopeError ? (
      <div className="mt-3 flex items-center gap-3">
        <FormError className="flex-1">Couldn&apos;t load transactions. Try again.</FormError>
        <Button type="button" variant="secondary" onClick={retryScope}>
          Try again
        </Button>
      </div>
    ) : null;

  const renderEmpty = (): React.ReactElement => {
    if (accounts.length === 0) {
      return (
        <EmptyState
          title="Add an account first"
          description="Transactions belong to an account. Add the one you spend from most and you can log or import right away."
          action={<ButtonLink href="/accounts">Add an account</ButtonLink>}
        />
      );
    }
    return (
      <EmptyState
        title="No transactions here"
        description={
          activeFilterCount > 0 || settledPayee || settledMobileSearch
            ? 'Nothing matches this search and these filters. Try a wider period or fewer filters.'
            : 'Import a CSV from your bank or add a transaction yourself.'
        }
      />
    );
  };

  const SearchIcon = pending ? Loader2 : Search;
  const searchIconClass = cn('text-ink-muted shrink-0', pending && 'animate-spin');
  return (
    <div className="mt-6.5 pb-20 lg:pb-0">
      {/* Desktop-only filter row; the mobile screen gets its own search +
          quick-filter pills below, matching the mockup. */}
      <div
        data-testid="transaction-filters-desktop"
        className="hidden items-center gap-2 lg:flex lg:flex-wrap"
      >
        <div
          data-testid="transactions-search-desktop"
          data-pending={pending ? 'true' : 'false'}
          className="border-control bg-paper-raised rounded-control flex shrink-0 items-center gap-2 border px-3.5 py-2"
        >
          <SearchIcon size={15} className={searchIconClass} aria-hidden="true" />
          <input
            type="text"
            value={payeeDraft}
            onChange={(e) => setPayeeDraft(e.target.value)}
            placeholder="Search payee"
            className="placeholder:text-ink-muted/70 w-36 bg-transparent text-sm outline-none"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={openFiltersDialog}
          icon={SlidersHorizontal}
          className="shrink-0"
        >
          Filters
          {activeFilterCount > 0 && (
            <span className="bg-ink text-on-ink rounded-full px-1.5 py-0.5 font-mono text-xs tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </Button>
        <div className="hidden flex-1 lg:block" />
        <ButtonLink href="/import" variant="secondary" icon={Upload}>
          Import CSV
        </ButtonLink>
        <Button
          type="button"
          variant="secondary"
          onClick={openMatchDialog}
          icon={ArrowLeftRight}
          loading={matchPending}
          className="shrink-0"
        >
          Match transfers
        </Button>
        <Button type="button" onClick={openCreate} icon={Plus} className="shrink-0">
          Log a transaction
        </Button>
      </div>

      {matchResult && (
        <p className="text-ink-muted mt-2 text-sm" role="status">
          {matchResult}
        </p>
      )}

      {isCreditCard && statementCycles && (
        <div className="mt-3">
          {selectedAccount.statementDay ? (
            <StatementPicker
              statementDay={selectedAccount.statementDay}
              range={{ from: filters.from, to: filters.to }}
              onSelect={(range) => pushFilters({ ...filters, ...range })}
            />
          ) : (
            <p className="text-ink-muted text-xs">
              Set a statement day on this account to view by statement.
            </p>
          )}
        </div>
      )}

      <div
        data-testid="transactions-summary"
        aria-busy={pending}
        className={cn('mt-3.5 hidden transition-opacity lg:block', pending && 'opacity-60')}
      >
        <TransactionTotals
          summary={includeInTotals(toTotals(summary, desktopCount), inclusion)}
          inclusion={inclusion}
          onInclusionChange={setInclusion}
          budgetComparison={budgetComparison}
        />
      </div>

      <div className="hidden lg:block">{renderScopeError()}</div>

      <div
        ref={desktopListRef}
        data-testid="transactions-list-desktop"
        aria-busy={pending}
        className={cn(
          'relative hidden transition-opacity lg:block',
          pending && 'pointer-events-none opacity-60',
        )}
      >
        {rows.length > 0 && (
          <div
            aria-hidden="true"
            className="text-ink-muted mt-5 flex items-center gap-5 px-6 text-xs font-semibold"
          >
            <span className="flex-1">Payee</span>
            <span className="w-[150px]">Category</span>
            <span className="w-[110px] text-right">Amount</span>
            <span className="w-[110px] text-right">Running total</span>
          </div>
        )}
        {rows.length === 0 ? (
          renderEmpty()
        ) : (
          <AnimatePresence mode="popLayout" initial={false} custom={animateRows}>
            {days.map(([day, dayRows]) => {
              const dayTotal = dayTotals.get(day) ?? 0;
              return (
                <m.div
                  key={day}
                  {...rowMotion}
                  className="mt-4"
                  data-testid="transaction-day-desktop"
                >
                  <div className="flex items-baseline gap-3 px-0.5 pb-2">
                    <h2 className="text-ink text-sm font-semibold">{formatDay(day)}</h2>
                    <span className="bg-line h-px flex-1" />
                    <span
                      data-testid="transaction-day-total"
                      className="text-ink-muted font-money text-xs"
                    >
                      {dayTotal > 0 ? '+' : dayTotal < 0 ? '-' : ''}
                      {formatMoney(Math.abs(dayTotal))}
                    </span>
                  </div>
                  <div className="bg-paper-raised rounded-card relative px-6">
                    <AnimatePresence mode="popLayout" initial={false} custom={animateRows}>
                      {dayRows.map((t) => (
                        <m.div
                          key={t.id}
                          {...rowMotion}
                          onClick={() => openDetail(t)}
                          className="ledger-row flex cursor-pointer items-center gap-5 py-3.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">
                              {t.payee || t.categoryName || 'Transaction'}
                            </div>
                            <div className="text-ink-muted mt-0.5 text-xs">{t.accountName}</div>
                            {/* non-interactive chip: the row already owns the click
                          (opens the detail drawer). The link to the history
                          entry lives in that drawer instead. */}
                            {t.importBatchFilename && (
                              <div className="text-ink-muted mt-0.5 flex items-center gap-1 text-xs">
                                <Upload size={11} />
                                <span className="truncate">{t.importBatchFilename}</span>
                              </div>
                            )}
                            <TransactionBadges transaction={t} className="mt-1" />
                            {t.spreadMonths !== null && t.spreadMonthlyAmount !== null && (
                              <div
                                className="text-ink-muted mt-0.5 flex items-center gap-1 text-xs"
                                data-testid="spread-chip"
                              >
                                <CalendarRange size={11} />
                                <span className="flex items-center gap-1">
                                  Spread over {t.spreadMonths} months,{' '}
                                  <Money
                                    value={t.spreadMonthlyAmount}
                                    tone="neutral"
                                    className="text-xs"
                                  />
                                  a month
                                </span>
                              </div>
                            )}
                          </div>
                          <span className="w-[150px] shrink-0">
                            <CategoryChip
                              name={t.categoryName}
                              needsCategory={needsCategory(t)}
                              className="max-w-full"
                            />
                          </span>
                          <Money
                            value={t.amount}
                            tone={t.type === 'INCOME' ? 'income' : 'expense'}
                            className="w-[110px] shrink-0 text-right text-sm font-medium"
                          />
                          <span
                            data-testid="running-balance"
                            className="text-ink-muted font-money w-[110px] shrink-0 text-right text-xs"
                          >
                            {formatMoney(runningBalance.get(t.id) ?? 0)}
                          </span>
                        </m.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </m.div>
              );
            })}
          </AnimatePresence>
        )}
        {renderLoadMore('desktop')}
      </div>

      <div className="lg:hidden">
        <div className="flex items-center gap-2">
          <div
            data-testid="transactions-search-mobile"
            data-pending={pending ? 'true' : 'false'}
            className="border-control bg-paper-raised rounded-control flex flex-1 items-center gap-2.25 border px-3.75 py-0"
          >
            <SearchIcon size={15} className={searchIconClass} aria-hidden="true" />
            <input
              type="text"
              value={mobileSearch}
              onChange={(e) => setMobileSearch(e.target.value)}
              placeholder="Search payee or amount"
              className="placeholder:text-ink-muted/70 min-h-[46px] flex-1 bg-transparent text-sm outline-none"
            />
          </div>
          <button
            type="button"
            onClick={openFiltersDialog}
            aria-label="Filters"
            data-testid="mobile-filters-button"
            className="border-control bg-paper-raised text-ink rounded-control relative flex h-[46px] w-[46px] shrink-0 items-center justify-center border"
          >
            <SlidersHorizontal size={17} />
            {activeFilterCount > 0 && (
              <span className="bg-ink text-on-ink absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-mono text-xs tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <div
          data-testid="transaction-filters"
          role="group"
          aria-label="Quick filters"
          className={cn(TAB_TRACK, 'mt-3')}
        >
          {(
            [
              ['all', 'All'],
              ['spending', 'Spending'],
              ['income', 'Income'],
              ['uncategorized', 'Uncategorized'],
            ] as [QuickFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => pushFilters({ ...filters, ...QUICK_FILTERS[key] })}
              aria-pressed={quickFilter === key}
              className={cn(tabClass(quickFilter === key, true), 'relative flex-auto')}
            >
              {label}
              {key === 'uncategorized' && uncategorizedCount > 0 && (
                <span className="bg-ink text-on-ink absolute -top-2 -right-2 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-mono text-xs tabular-nums">
                  <span className="sr-only"> </span>
                  {uncategorizedCount}
                </span>
              )}
            </button>
          ))}
        </div>

        <TransactionTotals
          summary={includeInTotals(toTotals(mobileSummary, totalCount), inclusion)}
          inclusion={inclusion}
          onInclusionChange={setInclusion}
          // search narrows the mobile totals, so they no longer compare
          budgetComparison={mobileSearch.trim() === '' ? budgetComparison : null}
          className={cn('mt-3.5 transition-opacity', pending && 'opacity-60')}
        />

        {renderScopeError()}

        <div
          ref={mobileListRef}
          data-testid="transactions-list-mobile"
          aria-busy={pending}
          className={cn('relative transition-opacity', pending && 'pointer-events-none opacity-60')}
        >
          {rows.length === 0 ? (
            renderEmpty()
          ) : (
            <AnimatePresence mode="popLayout" initial={false} custom={animateRows}>
              {days.map(([day, dayRows]) => {
                const dayTotal = dayTotals.get(day) ?? 0;
                return (
                  <m.div key={day} {...rowMotion} className="mt-5">
                    <div className="flex items-baseline justify-between gap-2.5 px-0.5 pb-2">
                      <h2 className="text-ink text-sm font-semibold">{formatDay(day)}</h2>
                      <span className="text-ink-muted font-money text-xs">
                        {dayTotal > 0 ? '+' : dayTotal < 0 ? '-' : ''}
                        {formatMoney(Math.abs(dayTotal))}
                      </span>
                    </div>
                    <div className="relative flex flex-col gap-2">
                      <AnimatePresence mode="popLayout" initial={false} custom={animateRows}>
                        {dayRows.map((t) => (
                          <m.div
                            key={t.id}
                            {...rowMotion}
                            data-testid="transaction-row-mobile"
                            onClick={() => openDetail(t)}
                            className="bg-paper-raised rounded-card cursor-pointer p-3.5"
                          >
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="truncate text-base font-semibold tracking-[-0.01em]">
                                {t.payee || t.categoryName || 'Transaction'}
                              </span>
                              <Money
                                value={t.amount}
                                tone={t.type === 'INCOME' ? 'income' : 'expense'}
                                className="shrink-0 text-base"
                              />
                            </div>
                            <TransactionBadges transaction={t} className="mt-1.5" />
                            <div className="mt-2.5 flex items-center justify-between gap-2.5">
                              <span className="text-ink-muted min-w-0 truncate text-xs">
                                {t.accountName}
                              </span>
                              <CategoryChip
                                name={t.categoryName}
                                needsCategory={needsCategory(t)}
                              />
                            </div>
                          </m.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  </m.div>
                );
              })}
            </AnimatePresence>
          )}
          {renderLoadMore('mobile')}
        </div>
      </div>

      <Drawer
        key={`dialog-${dialogKey}`}
        open={open}
        onClose={() => setOpen(false)}
        title="Log a transaction"
      >
        <TransactionForm
          accounts={accounts}
          categories={categories}
          onDone={() => setOpen(false)}
        />
      </Drawer>

      <Drawer
        key={`drawer-${drawerKey}`}
        open={detailOpen}
        onClose={closeDetail}
        title="Transaction"
      >
        {detail && (
          <>
            <div className="font-display text-section mt-4">
              {detail.payee || detail.categoryName || 'Transaction'}
            </div>
            <div className="mt-4.5">
              <TransactionForm
                transaction={detail}
                accounts={accounts}
                categories={categories}
                onDone={() => {
                  closeDetail();
                  // an edit past page 1 may not change SSR page 1, so reload explicitly
                  setReloadNonce((n) => n + 1);
                }}
              />
            </div>
            {detail.type === 'INCOME' && detail.isReimbursementIncome && (
              <ReimbursedExpensesList incomeTransactionId={detail.id} />
            )}
            {detail.importBatchFilename && detail.importBatchId && (
              <Link
                href={`/import/history/${detail.importBatchId}`}
                className="text-iris mt-3 block text-sm hover:underline"
              >
                Imported from {detail.importBatchFilename}
              </Link>
            )}
            <Button
              type="button"
              variant="danger"
              icon={Trash2}
              onClick={() => setConfirmDeleteId(detail.id)}
              className="mt-3 w-full"
            >
              Delete transaction
            </Button>
          </>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete transaction"
        description="Delete this transaction? This can't be undone."
        pending={deletePending}
        onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
      />
      <TransactionFiltersDialog
        key={`filters-${filtersDialogKey}`}
        open={filtersDialogOpen}
        onClose={() => setFiltersDialogOpen(false)}
        filters={filters}
        onApply={pushFilters}
        accounts={accounts}
        categories={categories}
      />
      <MatchTransfersDialog
        key={`match-${matchDialogKey}`}
        open={matchDialogOpen}
        onClose={() => setMatchDialogOpen(false)}
        onConfirm={handleMatchTransfers}
        pending={matchPending}
        viewFrom={filters.from}
      />

      <MobileActionBar />
    </div>
  );
};
