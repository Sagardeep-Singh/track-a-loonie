'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import { getJSON, patchJSON, postJSON } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormError } from '@/components/ui/field';
import { UpgradeLink } from '@/components/billing/upgrade-prompt';
import { formatPlanPrice, intervalLabel } from '@/lib/billing/format';
import type { BillingSummary, YearlySwitchPreview } from '@/lib/services/billing';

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
  const price = billing.price
    ? `${formatPlanPrice(billing.price.unitAmount, billing.price.currency)} ${intervalLabel(billing.price.interval)}. `
    : '';
  return end ? `${price}Renews on ${end}.` : price;
};

/** Current plan: cancel, resume or move to yearly here, change the card in Stripe's portal. */
export const BillingSection = ({ billing }: { billing: BillingSummary }): React.ReactElement => {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [portalOpened, setPortalOpened] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [loadingYearly, setLoadingYearly] = useState(false);
  const [yearlySwitch, setYearlySwitch] = useState<YearlySwitchPreview | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // The card or plan may have changed in the portal's tab, so refresh on the way back.
  useEffect(() => {
    if (!portalOpened) return;
    const refreshOnReturn = (): void => {
      if (document.visibilityState !== 'visible') return;
      setPortalOpened(false);
      startRefresh(() => router.refresh());
    };
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => document.removeEventListener('visibilitychange', refreshOnReturn);
  }, [portalOpened, router]);

  /** Opens Stripe's portal in its own tab, so the app stays open behind it. */
  const openPortal = async (): Promise<void> => {
    // opened before the request: browsers block a tab that opens after an await
    const tab = window.open('', '_blank');
    if (tab) {
      tab.opener = null;
      tab.document.title = 'Opening billing…';
    }
    setOpening(true);
    setError(null);
    const result = await postJSON<{ url: string }>('/api/billing/portal');
    setOpening(false);
    if (!result.ok) {
      tab?.close();
      setError(result.error ?? "Couldn't open billing. Try again in a moment.");
      return;
    }
    if (!tab) {
      // new tabs are blocked: open it here, Stripe's page links back to Settings
      window.location.assign(result.data.url);
      return;
    }
    setPortalOpened(true);
    tab.location.replace(result.data.url);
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

  const openYearlySwitch = async (): Promise<void> => {
    setLoadingYearly(true);
    setError(null);
    const result = await getJSON<YearlySwitchPreview>('/api/billing/yearly');
    setLoadingYearly(false);
    if (!result.ok) {
      setError(result.error ?? "Couldn't work out the yearly price. Try again in a moment.");
      startRefresh(() => router.refresh());
      return;
    }
    setYearlySwitch(result.data);
  };

  const switchToYearly = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    const result = await postJSON('/api/billing/yearly');
    setSaving(false);
    setYearlySwitch(null);
    if (!result.ok) {
      setError(result.error ?? "Couldn't switch to yearly. Try again in a moment.");
    }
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
            {billing.yearlyPrice && (
              <Button loading={loadingYearly || refreshing} onClick={openYearlySwitch}>
                Switch to yearly
              </Button>
            )}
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
            <Button variant="secondary" icon={ExternalLink} loading={opening} onClick={openPortal}>
              Manage billing <span className="sr-only">(opens in a new tab)</span>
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
      {billing.yearlyPrice && (
        <ConfirmDialog
          open={yearlySwitch !== null}
          title="Switch to yearly?"
          description={
            yearlySwitch
              ? `You'll be charged ${formatPlanPrice(yearlySwitch.amountDue, yearlySwitch.currency)} today. That's ${formatPlanPrice(billing.yearlyPrice.unitAmount, billing.yearlyPrice.currency)} for a year of ${billing.planName}, less what's left of the month you already paid for. Your year starts today and renews yearly until you cancel.`
              : ''
          }
          confirmLabel="Switch and pay"
          cancelLabel="Stay monthly"
          danger={false}
          pending={saving}
          onConfirm={switchToYearly}
          onCancel={() => setYearlySwitch(null)}
        />
      )}
    </div>
  );
};
