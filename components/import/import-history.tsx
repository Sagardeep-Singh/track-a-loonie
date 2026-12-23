'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Undo2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { RowAction } from '@/components/ui/row-action';
import { EmptyState } from '@/components/ui/empty-state';
import { Button, ButtonLink } from '@/components/ui/button';
import { UndoBatchModal } from '@/components/import/undo-batch-modal';
import { getJSON, postJSON } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import type { FrontendImportBatch } from '@/lib/services/importBatches';
import { FormError } from '@/components/ui/field';

const PAGE_SIZE = 25;

export const ImportHistory = ({
  initialBatches,
  initialNextCursor,
}: {
  initialBatches: FrontendImportBatch[];
  initialNextCursor: string | null;
}): React.ReactElement => {
  const router = useRouter();
  const [batches, setBatches] = useState(initialBatches);
  const [nextCursor, setNextCursor] = useState(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [undoBatch, setUndoBatch] = useState<FrontendImportBatch | null>(null);
  const [undoKey, setUndoKey] = useState(0);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  // router.refresh() re-fetches initialBatches from the server, but this state
  // was only seeded from it on mount — resync during render (React's documented
  // pattern for adjusting state from props) or an undo never shows as undone
  // without a full reload. handleLoadMore's appended pages fall away too, which
  // matches a refresh resetting back to the first page.
  const [prevInitialBatches, setPrevInitialBatches] = useState(initialBatches);
  if (initialBatches !== prevInitialBatches) {
    setPrevInitialBatches(initialBatches);
    setBatches(initialBatches);
  }

  const handleLoadMore = async (): Promise<void> => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError(null);
    const res = await getJSON<{ batches: FrontendImportBatch[]; nextCursor: string | null }>(
      `/api/import/batches?cursor=${nextCursor}&limit=${PAGE_SIZE}`,
    );
    setLoadingMore(false);
    if (!res.ok) {
      // retry in place: the button stays mounted and clickable
      setLoadError('Could not load more imports. Try again.');
      return;
    }
    const data = res.data;
    setBatches((current) => [...current, ...data.batches]);
    setNextCursor(data.nextCursor);
    // the "Load more" button unmounts on the last page, which would drop focus;
    // move it to the first newly-appended row instead
    const firstNew = data.batches[0];
    if (firstNew) {
      requestAnimationFrame(() => linkRefs.current[firstNew.id]?.focus());
    }
  };

  const openUndo = (batch: FrontendImportBatch): void => {
    setUndoKey((k) => k + 1);
    setUndoBatch(batch);
  };

  const handleUndo = async (batchId: string): Promise<void> => {
    const res = await postJSON(`/api/import/batches/${batchId}/undo`);
    if (!res.ok) {
      throw new Error('Undo failed');
    }
    setUndoBatch(null);
    router.refresh();
  };

  if (batches.length === 0) {
    return (
      <EmptyState
        title="No imports yet"
        description="Download a CSV from your bank and bring it in. Each import shows up here and can be undone."
        action={<ButtonLink href="/import">Import CSV</ButtonLink>}
      />
    );
  }

  return (
    <div className="mt-6">
      <Card className="p-0">
        <div className="border-line text-ink-muted hidden items-center gap-5 border-b px-6 py-3.5 text-xs font-semibold lg:flex">
          <span className="flex-1">Filename</span>
          <span className="w-[150px]">Account</span>
          <span className="w-[120px] text-right">Imported</span>
          <span className="w-[110px] text-right">Date</span>
          <span className="w-[90px]" />
        </div>
        {batches.map((batch) => (
          <div
            key={batch.id}
            className="ledger-row flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3.5 lg:flex-nowrap lg:px-6"
          >
            <div className="flex w-full min-w-0 items-center gap-2 lg:w-auto lg:flex-1">
              <Link
                ref={(node) => {
                  linkRefs.current[batch.id] = node;
                }}
                href={`/import/history/${batch.id}`}
                className="text-ink hover:text-iris truncate text-sm font-medium"
              >
                {batch.filename}
              </Link>
              <ChevronRight size={14} className="text-ink-muted shrink-0" aria-hidden="true" />
              {batch.status === 'UNDONE' && (
                <span className="border-line text-ink-muted shrink-0 rounded-full border px-2.5 py-1 text-xs">
                  Undone {batch.undoneAt ? formatDate(batch.undoneAt) : ''}
                </span>
              )}
            </div>
            <span className="text-ink-muted truncate text-sm lg:w-[150px]">
              {batch.accountName}
            </span>
            <span className="font-money text-sm tabular-nums lg:w-[120px] lg:text-right">
              <span className="text-ink block">{batch.importedCount} imported</span>
              {batch.skippedDuplicates > 0 && (
                <span className="text-ink-muted block">{batch.skippedDuplicates} skipped</span>
              )}
            </span>
            <span className="text-ink-muted font-mono text-xs tabular-nums lg:w-[110px] lg:text-right">
              {formatDate(batch.createdAt)}
            </span>
            <span className="ml-auto text-right lg:w-[90px]">
              {batch.status === 'ACTIVE' && (
                <RowAction icon={Undo2} danger onClick={() => openUndo(batch)}>
                  Undo
                </RowAction>
              )}
            </span>
          </div>
        ))}
      </Card>

      {nextCursor && (
        <div className="mt-5 flex flex-col items-center gap-2">
          <Button type="button" variant="secondary" loading={loadingMore} onClick={handleLoadMore}>
            Load more
          </Button>
          {loadError && <FormError>{loadError}</FormError>}
        </div>
      )}

      {undoBatch && (
        <UndoBatchModal
          key={`undo-${undoKey}`}
          open={undoBatch !== null}
          batch={undoBatch}
          transactionCount={undoBatch.importedCount}
          onConfirm={() => handleUndo(undoBatch.id)}
          onCancel={() => setUndoBatch(null)}
        />
      )}
    </div>
  );
};
