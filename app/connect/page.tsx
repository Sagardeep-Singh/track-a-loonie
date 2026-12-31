import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ConsentForm } from '@/components/connect/consent-form';
import { UpgradePrompt } from '@/components/billing/upgrade-prompt';
import { Card } from '@/components/ui/card';
import { switchAccountAction } from '@/lib/auth/connect-actions';
import {
  authorizeReturnTo,
  hasExpired,
  nextQuery,
  toQuery,
  type SearchParams,
} from '@/lib/auth/return-to';
import { getServerAuthSession } from '@/lib/auth/session';
import { getAppName } from '@/lib/services/connectedApps';
import { hasFeature } from '@/lib/services/entitlements';

export const metadata: Metadata = { title: 'Connect an app' };

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <main className="bg-paper min-h-screen px-5 py-8 lg:py-14">
    <div className="mx-auto max-w-[520px]">
      <h1 className="font-display text-ink text-[36px] leading-[45px] tracking-[-0.015em]">
        {title}
      </h1>
      {children}
    </div>
  </main>
);

/**
 * Where a signed-in user approves an app (Claude) that asked to connect. Better
 * Auth redirects here with the request, signed, in the query.
 */
const ConnectPage = async ({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<React.ReactElement> => {
  const params = await searchParams;
  const query = toQuery(params);
  const returnTo = authorizeReturnTo(params);
  const redirectUri = query.get('redirect_uri') ?? '';
  const appName = await getAppName(query.get('client_id') ?? '');

  if (!returnTo || !appName || !URL.canParse(redirectUri) || hasExpired(query)) {
    return (
      <Shell title="Nothing to connect">
        <p className="text-ink-muted mt-3 text-sm">
          This connection request expired. Start again from Claude.
        </p>
      </Shell>
    );
  }

  const session = await getServerAuthSession();
  if (!session) {
    redirect(`/login${nextQuery(returnTo)}`);
  }

  const { host, hostname } = new URL(redirectUri);
  return (
    <Shell title={`Connect ${appName} to Track a Loonie`}>
      <form action={switchAccountAction} className="text-ink-muted mt-3 text-sm">
        <input type="hidden" name="next" value={returnTo} />
        Signed in as <span className="text-ink font-medium">{session.user.email}</span>.{' '}
        <button type="submit" className="text-iris font-medium hover:underline">
          Not you?
        </button>
      </form>
      {(await hasFeature(session.user.id, 'aiConnector')) ? (
        <Card className="mt-6">
          <h2 className="font-display text-section">{appName} will be able to read</h2>
          <ul className="text-ink mt-3 list-disc space-y-1.5 pl-5 text-sm">
            <li>Your accounts and balances</li>
            <li>Your transactions, including payees, amounts and notes</li>
            <li>Your categories, budgets, trends and net worth</li>
          </ul>
          <p className="text-ink mt-3 text-sm">It can&rsquo;t change anything.</p>
          <p className="text-ink-muted mt-4 text-sm">
            Your data is sent to Anthropic when Claude uses it. You can disconnect any time in
            Settings.
          </p>
          <p className="text-ink-muted mt-2 text-sm">
            You&rsquo;ll go back to <span className="text-ink font-medium">{host}</span>.
            {LOOPBACK_HOSTS.includes(hostname) &&
              ' Only continue if you just started this from your own computer.'}
          </p>
          <ConsentForm oauthQuery={query.toString()} />
        </Card>
      ) : (
        <UpgradePrompt
          className="mt-6"
          title="The Claude connector is part of Plus"
          description="Upgrade, then connect again from Claude."
        />
      )}
    </Shell>
  );
};

export default ConnectPage;
