'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Section } from '@/components/ui/section';
import { Toast } from '@/components/ui/toast';
import { patchJSON } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import type { OverviewData } from '@/lib/services/overview';

/** The Overview's first few transactions without a category. One tap takes a rule's suggestion. */
export const CategoryQueue = ({
  triage,
}: {
  triage: OverviewData['triage'];
}): React.ReactElement | null => {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  // saved here but maybe still in `triage` until the refresh lands
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; undo: () => void } | null>(null);

  const rows = triage.rows.filter((r) => !savedIds.has(r.id));
  const total = triage.total - (triage.rows.length - rows.length);

  const undo = async (id: string): Promise<void> => {
    setToast(null);
    const res = await patchJSON(`/api/transactions/${id}`, { categoryId: null });
    if (!res.ok) {
      setError('Could not undo that. Try again from Transactions.');
      return;
    }
    setSavedIds((ids) => new Set([...ids].filter((saved) => saved !== id)));
    router.refresh();
  };

  const accept = async (row: OverviewData['triage']['rows'][number]): Promise<void> => {
    setError(null);
    setPendingId(row.id);
    const res = await patchJSON(`/api/transactions/${row.id}`, {
      categoryId: row.suggestedCategoryId,
    });
    setPendingId(null);
    if (!res.ok) {
      setError('Could not save that category. Try again.');
      return;
    }
    setSavedIds((ids) => new Set([...ids, row.id]));
    setToast({
      message: `Put ${row.payee} in ${row.suggestedCategoryName}`,
      undo: () => void undo(row.id),
    });
    router.refresh();
  };

  // stays mounted at zero, so the last one's Undo is still there
  return (
    <>
      {total > 0 && (
        <Section
          title={`${total} need${total === 1 ? 's' : ''} a category`}
          data-testid="category-queue"
          aside={
            <Link
              href="/categorize"
              className="text-iris -my-3 shrink-0 py-3 text-sm font-semibold hover:underline"
            >
              Open queue
            </Link>
          }
        >
          {error && <FormError className="mt-3">{error}</FormError>}
          <ul>
            {rows.map((row) => (
              <li
                key={row.id}
                className="ledger-row flex min-h-16 items-center justify-between gap-4 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{row.payee}</span>
                  <span className="text-ink-muted block font-mono text-xs">
                    {row.type === 'INCOME' && '+'}
                    {formatMoney(row.amount)}
                  </span>
                </span>
                {row.suggestedCategoryId ? (
                  <Button
                    type="button"
                    variant="suggest"
                    loading={pendingId === row.id}
                    disabled={pendingId !== null}
                    onClick={() => void accept(row)}
                    aria-label={`Put ${row.payee} in ${row.suggestedCategoryName}`}
                    className="shrink-0"
                  >
                    {row.suggestedCategoryName}
                  </Button>
                ) : (
                  <Link
                    href="/categorize"
                    aria-label={`Choose a category for ${row.payee}`}
                    className="text-iris shrink-0 py-2.5 text-sm font-semibold hover:underline"
                  >
                    Choose
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <AnimatePresence>
        {toast && (
          <Toast message={toast.message} onUndo={toast.undo} onDismiss={() => setToast(null)} />
        )}
      </AnimatePresence>
    </>
  );
};
