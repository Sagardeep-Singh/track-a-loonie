'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, m } from 'framer-motion';
import { Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { CategoryChip } from '@/components/ui/category-chip';
import { EmptyState } from '@/components/ui/empty-state';
import { RowAction } from '@/components/ui/row-action';
import { Button, ButtonLink } from '@/components/ui/button';
import { FormError, Input, Label, Select } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Modal } from '@/components/ui/modal';
import { deleteJSON, patchJSON, postJSON } from '@/lib/api-client';
import { listItemMotion } from '@/lib/motion/tokens';
import { useAnimateListChange } from '@/lib/motion/use-animate-list-change';
import type { FrontendCategoryRule } from '@/lib/services/categoryRules';
import type { FrontendCategory } from '@/lib/services/categories';

type ImportResult = {
  imported: number;
  skipped: Array<{ matchText: string; reason: string }>;
  createdCategories: string[];
};

type PreviewRow = {
  matchText: string;
  categoryName: string;
  priority: number;
  status: 'ready' | 'skip' | 'will-create';
  reason?: string;
  newCategoryName?: string;
};

export const RulesView = ({
  initialRules,
  categories,
}: {
  initialRules: FrontendCategoryRule[];
  categories: FrontendCategory[];
}): React.ReactElement => {
  const router = useRouter();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [matchText, setMatchText] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [priority, setPriority] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriority, setEditPriority] = useState('0');
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [previewRows, setPreviewRows] = useState<PreviewRow[] | null>(null);
  const [included, setIncluded] = useState<Set<number>>(new Set());
  const [confirming, setConfirming] = useState(false);

  const query = search.trim().toLowerCase();
  const visibleRules = useMemo(
    () =>
      query
        ? initialRules.filter(
            (r) =>
              r.matchText.toLowerCase().includes(query) ||
              r.categoryName.toLowerCase().includes(query),
          )
        : initialRules,
    [initialRules, query],
  );
  // Typing in search swaps many rows at once; only a delete or add animates.
  const animateRules = useAnimateListChange(visibleRules.map((r) => r.id));
  const ruleMotion = {
    ...listItemMotion,
    layout: animateRules ? listItemMotion.layout : false,
    initial: animateRules ? listItemMotion.initial : false,
  } as const;

  const handleAdd = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const res = await postJSON('/api/rules', { matchText, categoryId, priority });
    setPending(false);
    if (!res.ok) {
      setError('Could not add that rule.');
      return;
    }
    setMatchText('');
    setShowAddForm(false);
    router.refresh();
  };

  const handleDelete = async (id: string): Promise<void> => {
    setDeletePending(true);
    await deleteJSON(`/api/rules/${id}`);
    setDeletePending(false);
    setConfirmDeleteId(null);
    router.refresh();
  };

  const startEditPriority = (rule: FrontendCategoryRule): void => {
    setEditingId(rule.id);
    setEditPriority(String(rule.priority));
    setEditError(null);
  };

  const cancelEditPriority = (): void => {
    setEditingId(null);
    setEditError(null);
  };

  const saveEditPriority = async (id: string): Promise<void> => {
    if (editPriority.trim() === '') {
      setEditError('Priority is required.');
      return;
    }
    if (Number(editPriority) < 0) {
      setEditError('Priority cannot be negative.');
      return;
    }
    setEditPending(true);
    setEditError(null);
    const res = await patchJSON(`/api/rules/${id}`, { priority: editPriority });
    setEditPending(false);
    if (!res.ok) {
      setEditError('Could not update priority.');
      return;
    }
    setEditingId(null);
    router.refresh();
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportResult(null);
    setImporting(true);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await postJSON<{ rows: PreviewRow[] }>('/api/rules/import/preview', parsed);
      if (!res.ok) {
        setImportError('Could not read that file. Check it was exported from Rules.');
        return;
      }
      const { rows } = res.data;
      setPreviewRows(rows);
      setIncluded(new Set(rows.flatMap((r, i) => (r.status === 'ready' ? [i] : []))));
    } catch {
      setImportError('That file is not valid JSON.');
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const toggleIncluded = (index: number): void => {
    setIncluded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const cancelImport = (): void => {
    setPreviewRows(null);
    setIncluded(new Set());
  };

  const confirmImport = async (): Promise<void> => {
    if (!previewRows || included.size === 0) return;
    setConfirming(true);
    setImportError(null);
    const rules = previewRows
      .filter((_, i) => included.has(i))
      .map(({ matchText, categoryName, priority }) => ({ matchText, categoryName, priority }));

    const res = await postJSON<ImportResult>('/api/rules/import', { rules });
    setConfirming(false);
    if (!res.ok) {
      setImportError('Could not import the selected rules.');
      return;
    }
    setImportResult(res.data);
    setPreviewRows(null);
    setIncluded(new Set());
    router.refresh();
  };

  return (
    <div className="mt-6.5">
      <div className="mb-4.5 flex justify-end gap-2">
        <a
          href="/api/rules/export"
          download="trackaloonie-rules.json"
          className="border-line bg-paper-raised text-ink hover:border-iris inline-flex min-h-11 items-center gap-2 rounded-[10px] border px-4 text-sm font-semibold transition-colors duration-150 lg:min-h-9"
        >
          <Upload size={16} />
          Export rules
        </a>
        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="hidden"
        />
        <Button
          type="button"
          variant="secondary"
          icon={Download}
          loading={importing}
          onClick={() => importInputRef.current?.click()}
        >
          Import rules
        </Button>
      </div>

      {importError && <FormError className="mb-4">{importError}</FormError>}
      {importResult && (
        <p role="status" className="bg-sky-soft text-sky mb-4 rounded-lg px-4 py-3 text-sm">
          Imported {importResult.imported} rule{importResult.imported === 1 ? '' : 's'}.
          {importResult.createdCategories.length > 0 &&
            ` Created ${importResult.createdCategories.length} new categor${
              importResult.createdCategories.length === 1 ? 'y' : 'ies'
            }: ${importResult.createdCategories.join(', ')}.`}
          {importResult.skipped.length > 0 &&
            ` Skipped ${importResult.skipped.length}: ${importResult.skipped
              .map((s) => `"${s.matchText}" (${s.reason})`)
              .join(', ')}.`}
        </p>
      )}

      {categories.length === 0 ? (
        <EmptyState
          title="Add a category first"
          description="A rule puts matching transactions in a category, so there needs to be one to pick."
          action={<ButtonLink href="/categories">Add categories</ButtonLink>}
        />
      ) : (
        <>
          {/* phones get a search box and open the form from a button */}
          <div className="mb-2.5 lg:hidden">
            <div className="border-line bg-paper-raised flex items-center gap-2.25 rounded-[10px] border px-3.75 py-0">
              <Search size={15} className="text-ink-muted shrink-0" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search rules"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rules"
                className="placeholder:text-ink-muted/70 min-h-[46px] flex-1 bg-transparent text-base outline-none"
              />
            </div>
            {!showAddForm && (
              <Button
                type="button"
                icon={Plus}
                onClick={() => setShowAddForm(true)}
                className="mt-2.5 w-full"
              >
                New rule
              </Button>
            )}
          </div>
          <form
            onSubmit={handleAdd}
            className={cn(
              'border-line bg-paper-raised gap-2.5 rounded-2xl border p-4.5 lg:flex lg:flex-row lg:items-end',
              showAddForm ? 'flex flex-col' : 'hidden',
            )}
          >
            <div className="lg:flex-1">
              <Label htmlFor="rule-match">When the description contains</Label>
              <Input
                id="rule-match"
                value={matchText}
                onChange={(e) => setMatchText(e.target.value)}
                placeholder="e.g. superstore"
                required
              />
            </div>
            <div className="lg:w-[200px]">
              <Label htmlFor="rule-category">Put it in</Label>
              <Select
                id="rule-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="lg:w-24">
              <Label htmlFor="rule-priority">Priority</Label>
              <Input
                id="rule-priority"
                className="font-money"
                type="number"
                min="0"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              />
            </div>
            <div className="flex gap-2.5">
              <div className="flex-1 lg:hidden">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowAddForm(false)}
                  className="w-full"
                >
                  Cancel
                </Button>
              </div>
              <Button type="submit" icon={Plus} loading={pending} className="flex-1 lg:min-h-10">
                Add rule
              </Button>
            </div>
          </form>
        </>
      )}
      {error && <FormError className="mt-2">{error}</FormError>}

      {initialRules.length === 0 ? (
        categories.length > 0 && (
          <EmptyState
            title="No rules yet"
            description="A rule files matching transactions for you, so “superstore” can always land in Groceries."
          />
        )
      ) : (
        <>
          {initialRules.length > 10 && (
            <div className="relative mt-4.5 hidden lg:block">
              <Search
                size={15}
                className="text-ink-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
              />
              <Input
                aria-label="Search rules"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by match text or category"
              />
            </div>
          )}
          <div className="border-line bg-paper-raised relative mt-4.5 hidden rounded-2xl border px-6 lg:block">
            <div className="border-line text-ink-muted flex items-center gap-5 border-b py-3.5 text-xs font-semibold">
              <span className="flex-1">Match</span>
              <span className="w-[150px]">Category</span>
              <span className="w-[200px] text-right">Priority</span>
              <span className="w-[90px] text-right">Applied</span>
              <span className="w-[80px]" />
            </div>
            {visibleRules.length === 0 ? (
              <p className="text-ink-muted py-6 text-center text-sm">
                No rules match &ldquo;{search}&rdquo;.
              </p>
            ) : (
              <AnimatePresence mode="popLayout" initial={false} custom={animateRules}>
                {visibleRules.map((rule) => (
                  <m.div
                    key={rule.id}
                    {...ruleMotion}
                    className="ledger-row flex items-center gap-5 py-3.5"
                  >
                    <span className="min-w-0 flex-1 font-mono text-sm">
                      contains &ldquo;{rule.matchText}&rdquo;
                    </span>
                    <span className="w-[150px]">
                      <CategoryChip name={rule.categoryName} />
                    </span>
                    <span className="relative w-[200px] text-right">
                      {editingId === rule.id ? (
                        <span className="flex items-center justify-end gap-1">
                          <Input
                            aria-label={`Priority for ${rule.matchText}`}
                            className="font-money max-w-16 text-right"
                            type="number"
                            min="0"
                            autoFocus
                            value={editPriority}
                            onChange={(e) => setEditPriority(e.target.value)}
                          />
                          <Button
                            type="button"
                            loading={editPending}
                            onClick={() => saveEditPriority(rule.id)}
                            className="px-3"
                          >
                            Save
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={editPending}
                            onClick={cancelEditPriority}
                            className="px-2"
                          >
                            Cancel
                          </Button>
                          {editError && (
                            <span className="text-rose bg-paper-raised border-line absolute top-full right-0 z-10 mt-1 w-max max-w-[200px] rounded-md border px-2 py-1 text-xs whitespace-normal">
                              {editError}
                            </span>
                          )}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditPriority(rule)}
                          aria-label={`Edit priority for ${rule.matchText}, now ${rule.priority}`}
                          className="text-ink-muted hover:text-iris font-money inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm"
                          title="Lower number wins when more than one rule matches"
                        >
                          {rule.priority}
                          <Pencil size={11} />
                        </button>
                      )}
                    </span>
                    <span className="text-ink-muted w-[90px] text-right font-mono text-sm tabular-nums">
                      {rule.appliedCount}
                    </span>
                    <span className="w-[80px] text-right">
                      <RowAction icon={Trash2} danger onClick={() => setConfirmDeleteId(rule.id)}>
                        Delete
                      </RowAction>
                    </span>
                  </m.div>
                ))}
              </AnimatePresence>
            )}
          </div>

          {/* Mobile: one card per rule — the desktop table's fixed columns
              don't fit at 402px. */}
          <div className="mt-4.5 lg:hidden">
            {visibleRules.some((r) => r.overlapCount > 0) && (
              <div className="border-iris/35 bg-iris-soft mb-3 flex items-start gap-2.5 rounded-xl border p-3.5">
                <p className="text-ink-muted text-xs leading-snug">
                  Some rules can match the same payee. Only those need a priority. The rest
                  don&rsquo;t show one.
                </p>
              </div>
            )}

            {visibleRules.length === 0 ? (
              <p className="text-ink-muted py-6 text-center text-sm">
                No rules match &ldquo;{search}&rdquo;.
              </p>
            ) : (
              <div className="relative flex flex-col gap-2.5">
                <AnimatePresence mode="popLayout" initial={false} custom={animateRules}>
                  {visibleRules.map((rule) => (
                    <m.div
                      key={rule.id}
                      {...ruleMotion}
                      className="border-line bg-paper-raised rounded-2xl border p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-sm break-words">
                            contains &ldquo;{rule.matchText}&rdquo;
                          </div>
                          <div className="mt-2 flex items-center gap-1.5">
                            <CategoryChip name={rule.categoryName} />
                          </div>
                          {rule.overlapCount > 0 ? (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <span className="bg-brass-soft text-brass rounded-full px-2.25 py-1 text-xs font-semibold">
                                Overlaps {rule.overlapCount} rule
                                {rule.overlapCount === 1 ? '' : 's'}
                              </span>
                              {rule.overlap && (
                                <span className="text-ink-muted text-xs">
                                  {rule.overlap.wins ? 'Wins over' : 'Loses to'} &ldquo;
                                  {rule.overlap.matchText}&rdquo;, priority {rule.overlap.priority}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="text-ink-muted mt-2.5 text-xs">
                              {rule.appliedCount > 0
                                ? `Applied to ${rule.appliedCount} transaction${rule.appliedCount === 1 ? '' : 's'}`
                                : 'Never matched. Check the spelling.'}
                            </div>
                          )}
                          {editingId === rule.id && (
                            <div className="mt-2.5 flex items-center gap-1.5">
                              <span className="text-ink-muted text-xs">Priority</span>
                              <Input
                                aria-label={`Priority for ${rule.matchText}`}
                                className="font-money max-w-20 text-right"
                                type="number"
                                min="0"
                                autoFocus
                                value={editPriority}
                                onChange={(e) => setEditPriority(e.target.value)}
                              />
                              <Button
                                type="button"
                                loading={editPending}
                                onClick={() => saveEditPriority(rule.id)}
                                className="px-3"
                              >
                                Save
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                disabled={editPending}
                                onClick={cancelEditPriority}
                                className="px-2"
                              >
                                Cancel
                              </Button>
                            </div>
                          )}
                          {editError && editingId === rule.id && (
                            <FormError className="mt-2">{editError}</FormError>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => startEditPriority(rule)}
                            aria-label="Edit rule"
                            className="text-ink-muted flex size-11 items-center justify-center"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rule.id)}
                            aria-label="Delete rule"
                            className="text-ink-muted hover:text-rose flex size-11 items-center justify-center"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </m.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </>
      )}
      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete rule"
        description="Delete this categorization rule? Transactions won't be recategorized automatically anymore for this match."
        pending={deletePending}
        onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
      />
      <Modal
        open={previewRows !== null}
        onClose={cancelImport}
        title="Review rules to import"
        className="max-w-lg"
      >
        {previewRows && (
          <>
            <p className="text-ink-muted mb-3 text-sm">
              {included.size} of {previewRows.length} selected. Uncheck any row to leave it out.
            </p>
            <div className="border-line max-h-80 overflow-y-auto rounded-lg border">
              {previewRows.map((row, i) => (
                <label
                  key={`${row.matchText}-${row.categoryName}-${i}`}
                  className="border-line flex cursor-pointer items-start gap-2.5 border-b p-2.5 text-sm last:border-b-0"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={included.has(i)}
                    onChange={() => toggleIncluded(i)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-xs">
                      &ldquo;{row.matchText}&rdquo;
                    </span>
                    <span className="text-ink-muted block text-xs">
                      {row.status === 'ready' && <>Goes in {row.categoryName}</>}
                      {row.status === 'will-create' && (
                        <span className="bg-iris-soft text-iris mt-1 inline-block rounded-full px-2.5 py-1 text-xs">
                          Will create category &ldquo;{row.newCategoryName}&rdquo;
                        </span>
                      )}
                      {row.status === 'skip' && (
                        <span className="text-rose">Skipped: {row.reason}</span>
                      )}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {importError && <FormError className="mt-3">{importError}</FormError>}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={cancelImport}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={confirmImport}
                loading={confirming}
                disabled={included.size === 0}
              >
                Import {included.size > 0 ? included.size : ''} rule
                {included.size === 1 ? '' : 's'}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};
