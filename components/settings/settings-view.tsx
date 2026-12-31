'use client';

import { useSyncExternalStore } from 'react';
import { ChangePasswordForm } from '@/components/settings/change-password-form';
import { RemindersSection } from '@/components/settings/reminders-section';
import { AiCategorizationSection } from '@/components/settings/ai-categorization-section';
import { ConnectedAppsSection } from '@/components/settings/connected-apps-section';
import { BudgetingSection } from '@/components/settings/budgeting-section';
import { ExportDataCard } from '@/components/settings/export-data-card';
import { ImportDataCard } from '@/components/settings/import-data-card';
import { DeleteAccountCard } from '@/components/settings/delete-account-card';
import { BillingSection } from '@/components/settings/billing-section';
import { UpgradePrompt } from '@/components/billing/upgrade-prompt';
import { usePlan } from '@/components/billing/plan-provider';
import type { BillingSummary } from '@/lib/services/billing';
import { SettingsTabs } from '@/components/settings/settings-tabs';
import { pillOption } from '@/components/settings/pills';
import { PillGroup, PillHighlight } from '@/components/settings/pill-group';
import type { FrontendReminderPreference } from '@/lib/services/reminders';
import type { FrontendPushSubscription } from '@/lib/services/pushSubscriptions';
import type { AiModelsResult, FrontendAiSettings } from '@/lib/services/aiSettings';
import type { FrontendConnectedApp } from '@/lib/services/connectedApps';
import type { FrontendAccount } from '@/lib/services/accounts';
import type { FrontendBudgetSettings } from '@/lib/services/zeroBased';
import {
  APPEARANCES,
  getAppearanceServerSnapshot,
  getAppearanceSnapshot,
  savePreferences,
  subscribeToPreferences,
  type Appearance,
} from '@/lib/preferences';

const APPEARANCE_LABELS: Record<Appearance, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export const SettingsView = ({
  email,
  hasPassword,
  googleReauthenticatedAt,
  remindersAvailable,
  reminderPreference,
  pushDevices,
  aiSettings,
  aiModels,
  budgetSettings,
  accounts,
  billing,
  connectorUrl,
  connectedApps,
}: {
  email: string;
  hasPassword: boolean;
  googleReauthenticatedAt: number | null;
  remindersAvailable: boolean;
  reminderPreference: FrontendReminderPreference;
  pushDevices: FrontendPushSubscription[];
  aiSettings: FrontendAiSettings;
  aiModels: AiModelsResult;
  budgetSettings: FrontendBudgetSettings;
  accounts: FrontendAccount[];
  billing: BillingSummary;
  connectorUrl: string;
  connectedApps: FrontendConnectedApp[];
}): React.ReactElement => {
  const { entitlements } = usePlan();
  const appearance = useSyncExternalStore(
    subscribeToPreferences,
    getAppearanceSnapshot,
    getAppearanceServerSnapshot,
  );

  return (
    <SettingsTabs
      account={
        <>
          <div className="bg-paper-raised rounded-card p-5">
            <h2 className="font-display text-section">Account</h2>
            <div className="ledger-row flex items-center gap-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">Email</div>
                <div className="text-ink-muted mt-0.5 text-xs">Signed in as</div>
              </div>
              <span className="text-ink-muted rounded-control shrink-0 px-3.5 py-2 text-sm">
                {email}
              </span>
            </div>
          </div>

          {billing.enabled && <BillingSection billing={billing} />}

          <div className="bg-paper-raised rounded-card p-5">
            <h2 className="font-display text-section">Change password</h2>
            {hasPassword ? (
              <ChangePasswordForm />
            ) : (
              <p className="text-ink-muted mt-3 text-sm">
                You signed in with Google, so there&rsquo;s no password to change.
              </p>
            )}
          </div>

          <DeleteAccountCard
            email={email}
            hasPassword={hasPassword}
            googleReauthenticatedAt={googleReauthenticatedAt}
          />
        </>
      }
      preferences={
        <>
          <div className="bg-paper-raised rounded-card p-5">
            <h2 className="font-display text-section">Preferences</h2>
            <div className="flex flex-col items-start gap-2.5 py-3.5 sm:flex-row sm:items-center sm:gap-5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">Appearance</div>
                <div className="text-ink-muted mt-0.5 text-xs">
                  Light, dark, or match your device
                </div>
              </div>
              <PillGroup>
                {APPEARANCES.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={appearance === a}
                    onClick={() => savePreferences(a)}
                    className={pillOption(appearance === a)}
                  >
                    <PillHighlight active={appearance === a} />
                    <span className="relative">{APPEARANCE_LABELS[a]}</span>
                  </button>
                ))}
              </PillGroup>
            </div>
          </div>

          <BudgetingSection settings={budgetSettings} accounts={accounts} />

          {remindersAvailable && !entitlements.features.pushReminders ? (
            <div className="bg-paper-raised rounded-card p-5">
              <h2 className="font-display text-section mb-3">Reminders</h2>
              <UpgradePrompt compact title="Push reminders are part of Plus." />
            </div>
          ) : (
            <RemindersSection
              available={remindersAvailable}
              preference={reminderPreference}
              devices={pushDevices}
            />
          )}
        </>
      }
      ai={
        <>
          <AiCategorizationSection settings={aiSettings} models={aiModels} />
          <ConnectedAppsSection
            available={entitlements.features.aiConnector}
            connectorUrl={connectorUrl}
            apps={connectedApps}
          />
        </>
      }
      data={
        <>
          <ExportDataCard />
          <ImportDataCard />
        </>
      }
    />
  );
};
