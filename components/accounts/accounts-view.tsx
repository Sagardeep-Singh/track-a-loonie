'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChartLine, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { RowAction } from '@/components/ui/row-action';
import { Modal } from '@/components/ui/modal';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { AccountForm } from '@/components/accounts/account-form';
import { UpgradePrompt } from '@/components/billing/upgrade-prompt';
import { usePlan } from '@/components/billing/plan-provider';
import { BalanceChange } from '@/components/accounts/balance-change';
import { BalanceLineChart } from '@/components/accounts/balance-line-chart';
import { BalanceUpdateForm } from '@/components/accounts/balance-update-form';
import { HistoryRangePills } from '@/components/accounts/history-range-pills';
import { ReimbursementSummaryCard } from '@/components/accounts/reimbursement-summary-card';
import { deleteJSON } from '@/lib/api-client';
import {
  ACCOUNT_TYPE_GROUPS,
  accountTypeGroup,
  accountTypeLabel,
  isLiabilityAccountType,
} from '@/lib/account-types';
import { formatDate, formatMoney, ordinal } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { NetWorthHistory } from '@/lib/services/accountBalances';
import type { FrontendAccount } from '@/lib/services/accounts';
import type { FrontendReimbursementPendingSummary } from '@/lib/services/reimbursements';

const money = (value: number): string => formatMoney(Math.abs(value));

export const AccountsView = ({
  initialAccounts,
  pendingReimbursement,
  netWorthHistory,
  zeroBased = false,
}: {
  initialAccounts: FrontendAccount[];
  pendingReimbursement: FrontendReimbursementPendingSummary;
  netWorthHistory: NetWorthHistory;
  zeroBased?: boolean;
}): React.ReactElement => {
  const router = useRouter();
  const accountLimit = usePlan().entitlements.limits.accounts;
  const [dialogKey, setDialogKey] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<FrontendAccount | undefined>(undefined);
  const [confirmDelete, setConfirmDelete] = useState<FrontendAccount | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [loggingFor, setLoggingFor] = useState<FrontendAccount | null>(null);

  const openCreate = (): void => {
    setEditing(undefined);
    setDialogKey((k) => k + 1);
    setOpen(true);
  };

  const openEdit = (account: FrontendAccount): void => {
    setEditing(account);
    setDialogKey((k) => k + 1);
    setOpen(true);
  };

  const handleDelete = async (id: string): Promise<void> => {
    setDeletePending(true);
    await deleteJSON(`/api/accounts/${id}`);
    setDeletePending(false);
    setConfirmDelete(null);
    router.refresh();
  };

  const netWorth = initialAccounts.reduce((sum, a) => sum + Number(a.balance), 0);
  const totalTransactions = initialAccounts.reduce((sum, a) => sum + a.transactionCount, 0);
  const lastImportAt = initialAccounts.reduce<string | null>(
    (latest, a) =>
      a.lastImportAt && (!latest || a.lastImportAt > latest) ? a.lastImportAt : latest,
    null,
  );

  const renderAccountCard = (account: FrontendAccount, index: number): React.ReactElement => {
    const balance = Number(account.balance);
    const isCreditCard = account.type === 'CREDIT_CARD';
    const isLiability = isLiabilityAccountType(account.type);
    const owing = isLiability && balance < 0;
    const noStartingBalance = Number(account.startingBalance) === 0 && balance < 0;
    return (
      <div
        key={account.id}
        style={{ '--i': index } as React.CSSProperties}
        className={cn(
          'stagger-item bg-paper-raised rounded-card p-5.5',
          noStartingBalance && 'ring-brass ring-1',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/accounts/${account.id}`}
              className="-my-3 inline-block py-3 text-base font-semibold hover:underline"
            >
              {account.name}
            </Link>
            <div className="text-ink-muted mt-0.5 text-xs">{accountTypeLabel(account.type)}</div>
          </div>
        </div>
        <div className="mt-2.5 flex items-baseline gap-2">
          <span
            className={cn(
              'font-mono text-2xl font-medium tracking-[-0.02em] tabular-nums',
              !isLiability && balance < 0 && 'text-rose',
            )}
          >
            {!isLiability && balance < 0 ? '-' : ''}
            {money(balance)}
          </span>
          {owing && <span className="text-ink-muted text-xs">owing</span>}
        </div>

        {noStartingBalance && (
          <div className="bg-brass-soft mt-3 flex items-start gap-2.5 rounded-xl px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-ink text-xs leading-snug">
                This is negative because no starting balance was set. It&rsquo;s the sum of
                transactions only.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => openEdit(account)}
                className="mt-2"
              >
                Set starting balance
              </Button>
            </div>
          </div>
        )}

        <div className="text-ink-muted mt-3 text-xs">
          {zeroBased && !account.onBudget ? 'Off-budget, ' : ''}
          {account.tracksBalance ? (
            account.balanceUpdatedAt ? (
              `Balance updated ${formatDate(account.balanceUpdatedAt)}`
            ) : (
              'No balance updates yet'
            )
          ) : (
            <>
              {isCreditCard && account.statementDay
                ? `Statement closes the ${ordinal(account.statementDay)}, `
                : ''}
              {account.transactionCount} transaction{account.transactionCount === 1 ? '' : 's'}
              {!isCreditCard &&
                (account.lastImportAt ? `, last import ${formatDate(account.lastImportAt)}` : '')}
            </>
          )}
        </div>

        <div className="border-line mt-4.5 flex flex-wrap gap-2 border-t pt-4">
          {account.tracksBalance && (
            <Button
              type="button"
              variant="secondary"
              icon={RefreshCw}
              onClick={() => setLoggingFor(account)}
            >
              Log balance
            </Button>
          )}
          <ButtonLink href={`/accounts/${account.id}`} variant="secondary" icon={ChartLine}>
            History
          </ButtonLink>
          <RowAction icon={Pencil} onClick={() => openEdit(account)}>
            Edit
          </RowAction>
          <RowAction icon={Trash2} danger onClick={() => setConfirmDelete(account)}>
            Delete
          </RowAction>
        </div>
      </div>
    );
  };

  // startIndex keeps the stagger animation continuous across groups
  const groups: { group: string; accounts: FrontendAccount[]; startIndex: number }[] = [];
  let startIndex = 0;
  for (const group of ACCOUNT_TYPE_GROUPS) {
    const accounts = initialAccounts.filter((a) => accountTypeGroup(a.type) === group);
    if (accounts.length === 0) continue;
    groups.push({ group, accounts, startIndex });
    startIndex += accounts.length;
  }

  const addButton = (
    <Button type="button" icon={Plus} onClick={openCreate}>
      Add an account
    </Button>
  );

  return (
    <div className="mt-6.5">
      {initialAccounts.length > 0 && <ReimbursementSummaryCard summary={pendingReimbursement} />}

      {initialAccounts.length > 0 && (
        <div className="bg-paper-raised rounded-card mb-4 p-5.5">
          <div className="text-ink-muted text-xs">
            Net across {initialAccounts.length} account{initialAccounts.length === 1 ? '' : 's'}
          </div>
          <div
            className={cn(
              'mt-1.5 font-mono text-2xl font-medium tracking-[-0.02em] tabular-nums',
              netWorth < 0 ? 'text-rose' : 'text-ink',
            )}
          >
            {netWorth < 0 ? '-' : ''}
            {money(netWorth)}
          </div>
          <div className="text-ink-muted mt-1.5 text-xs">
            {lastImportAt ? `As of your ${formatDate(lastImportAt)} import, ` : ''}
            {totalTransactions} transaction{totalTransactions === 1 ? '' : 's'}
          </div>
          <section aria-label="Net worth over time" className="border-line mt-4 border-t pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <BalanceChange
                change={netWorthHistory.change}
                rangeLabel={`the last ${netWorthHistory.range} months`}
              />
              <HistoryRangePills basePath="/accounts" range={netWorthHistory.range} />
            </div>
            <BalanceLineChart
              points={netWorthHistory.points}
              label="Net worth at the end of each month"
            />
          </section>
        </div>
      )}

      {groups.map(({ group, accounts, startIndex }) => (
        <section key={group} aria-label={group} className="mb-6">
          <h2 className="text-ink-muted mb-2.5 text-xs">{group}</h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {accounts.map((account, i) => renderAccountCard(account, startIndex + i))}
          </div>
        </section>
      ))}

      {initialAccounts.length === 0 ? (
        <EmptyState
          title="No accounts yet"
          description="Add the account your money moves through, like chequing or a credit card. You can add the rest any time."
          action={addButton}
        />
      ) : accountLimit !== null && initialAccounts.length >= accountLimit ? (
        <UpgradePrompt
          title={`Free includes ${accountLimit} accounts`}
          description="Plus tracks every account you have, with all of your history."
        />
      ) : (
        addButton
      )}

      <Modal
        key={dialogKey}
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit account' : 'Add account'}
      >
        <AccountForm account={editing} onDone={() => setOpen(false)} zeroBased={zeroBased} />
      </Modal>
      <Modal
        open={loggingFor !== null}
        onClose={() => setLoggingFor(null)}
        title={loggingFor ? `Log balance for ${loggingFor.name}` : 'Log balance'}
      >
        {loggingFor && (
          <BalanceUpdateForm
            accountId={loggingFor.id}
            currentBalance={loggingFor.balance}
            onDone={() => setLoggingFor(null)}
          />
        )}
      </Modal>
      <ConfirmDialog
        open={confirmDelete !== null}
        title={confirmDelete ? `Delete ${confirmDelete.name}` : 'Delete account'}
        description={
          confirmDelete?.transactionCount
            ? `Delete this account and its ${confirmDelete.transactionCount} transaction${confirmDelete.transactionCount === 1 ? '' : 's'}? This can't be undone.`
            : "Delete this account? This can't be undone."
        }
        pending={deletePending}
        onConfirm={() => confirmDelete && handleDelete(confirmDelete.id)}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};
