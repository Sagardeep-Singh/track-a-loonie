import { getServerAuthSession } from '@/lib/auth/session';
import { SettingsView } from '@/components/settings/settings-view';
import { ScreenHeader } from '@/components/nav/screen-header';
import { SourceLink } from '@/components/nav/source-link';
import { userHasPassword } from '@/lib/services/users';
import { getReminderPreference } from '@/lib/services/reminders';
import { listPushSubscriptions } from '@/lib/services/pushSubscriptions';
import { getAiSettings, listAiModels } from '@/lib/services/aiSettings';
import { getBudgetSettings } from '@/lib/services/zeroBased';
import { listAccounts } from '@/lib/services/accounts';
import { getBillingSummary } from '@/lib/services/billing';
import { listConnectedApps } from '@/lib/services/connectedApps';
import { connectorResource } from '@/lib/auth/connector';

const SettingsPage = async (): Promise<React.ReactElement> => {
  const session = await getServerAuthSession();
  const [
    hasPassword,
    reminderPreference,
    pushDevices,
    aiSettings,
    aiModels,
    budgetSettings,
    accounts,
    billing,
    connectedApps,
  ] = await Promise.all([
    userHasPassword(session!.user.id),
    getReminderPreference(session!.user.id),
    listPushSubscriptions(session!.user.id),
    getAiSettings(session!.user.id),
    // Safe to sit in this Promise.all precisely because it never rejects: it
    // returns a discriminated union rather than throwing on a provider blip,
    // so a provider outage cannot take password change, reminders, export and
    // import down with it.
    listAiModels(session!.user.id),
    getBudgetSettings(session!.user.id),
    listAccounts(session!.user.id),
    getBillingSummary(session!.user.id),
    listConnectedApps(session!.user.id),
  ]);

  return (
    <div className="max-w-[720px] animate-[fade-up_0.3s_ease-out]">
      <ScreenHeader title="Settings" description="Your account, preferences and data." />
      <SettingsView
        email={session!.user.email ?? ''}
        hasPassword={hasPassword}
        googleReauthenticatedAt={session!.user.signedInAt}
        // Read on the server so a deployment without VAPID keys renders the
        // unavailable copy in the first HTML, not after a client-side check.
        remindersAvailable={Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)}
        reminderPreference={reminderPreference}
        pushDevices={pushDevices}
        aiSettings={aiSettings}
        aiModels={aiModels}
        budgetSettings={budgetSettings}
        // balance-tracked accounts are always off-budget
        accounts={accounts.filter((a) => !a.tracksBalance)}
        billing={billing}
        connectorUrl={connectorResource()}
        connectedApps={connectedApps}
      />
      <SourceLink className="mt-12 text-center" />
    </div>
  );
};

export default SettingsPage;
