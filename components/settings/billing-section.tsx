'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard } from 'lucide-react';
import { patchJSON, postJSON } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormError } from '@/components/ui/field';
import { UpgradeLink } from '@/components/billing/upgrade-prompt';
import type { BillingSummary } from '@/lib/services/billing';

const DATE = new Intl.DateTimeFormat('en-CA', { dateStyle: 'long', timeZone: 'UTC' });

const endDate = (billing: BillingSummary): string | null =>
  billing.currentPeriodEnd ? DATE.format(new Date(billing.currentPeriodEnd)) : null;

const statusLine = (billing: BillingSummary): string => {
  if (!billing.isPaid) {
    const { limits, historyMonths } = billing.entitlements;
    return `${limits.accounts ?? 'Unlimited'} accounts and your last ${historyMonths ?? 'all'} months. Plus unlocks everything.`;
  }
  const end = endDate(billing);
  if (billing.status === 'PAST_DUE') {
    return "Your last payment didn't go through. Update your card to keep Plus.";
  }
  if (billing.cancelAtPeriodEnd) return end ? `Ends on ${end}. You won't be charged again.` : '';
  return end ? `Renews on ${end}.` : '';
};

/** Current plan: cancel or resume it here, change the card or plan in Stripe's portal. */
export const BillingSection = ({ billing }: { billing: BillingSummary }): React.ReactElement => {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const openPortal = async (): Promise<void> => {
    setOpening(true);
    setError(null);
    const result = await postJSON<{ url: string }>('/api/billing/portal');
    if (!result.ok) {
      setOpening(false);
      setError(result.error ?? "Couldn't open billing. Try again in a moment.");
      return;
    }
    window.location.assign(result.data.url);
  };

  const setCancel = async (cancelAtPeriodEnd: boolean): Promise<void> => {
    setSaving(true);
    setError(null);
    const result = await patchJSON('/api/billing/subscription', { cancelAtPeriodEnd });
    setSaving(false);
    setConfirmingCancel(false);
    if (!result.ok) {
      setError(result.error ?? "Couldn't update your plan. Try again in a moment.");
    }
    // also after a failure: the plan may have ended in the meantime
    startRefresh(() => router.refresh());
  };

  return (
    <div className="bg-paper-raised rounded-card p-5">
      <h2 className="font-display text-section">Plan</h2>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 py-3.5">
        <div className="min-w-0 flex-1 basis-52">
          <div className="text-sm font-medium" data-testid="current-plan">
            {billing.planName}
          </div>
          <div className="text-ink-muted mt-0.5 text-xs">{statusLine(billing)}</div>
        </div>
        {billing.isPaid || billing.canManage ? (
          <div className="flex flex-wrap gap-2">
            {!billing.isPaid && <UpgradeLink />}
            {billing.isPaid &&
              (billing.cancelAtPeriodEnd ? (
                <Button loading={saving || refreshing} onClick={() => setCancel(false)}>
                  Resume {billing.planName}
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  loading={refreshing}
                  onClick={() => setConfirmingCancel(true)}
                >
                  Cancel {billing.planName}
                </Button>
              ))}
            <Button variant="secondary" icon={CreditCard} loading={opening} onClick={openPortal}>
              Manage billing
            </Button>
          </div>
        ) : (
          <UpgradeLink />
        )}
      </div>
      {error && <FormError>{error}</FormError>}
      <ConfirmDialog
        open={confirmingCancel}
        title={`Cancel ${billing.planName}?`}
        description={`You'll keep ${billing.planName} until ${endDate(billing) ?? 'the end of the period you paid for'}, then move to Free. Nothing you've added is deleted, and you can resume any time before then.`}
        confirmLabel={`Cancel ${billing.planName}`}
        cancelLabel={`Keep ${billing.planName}`}
        danger={false}
        pending={saving}
        onConfirm={() => setCancel(true)}
        onCancel={() => setConfirmingCancel(false)}
      />
    </div>
  );
};
