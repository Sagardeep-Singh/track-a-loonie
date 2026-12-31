'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteJSON } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormError } from '@/components/ui/field';
import { UpgradePrompt } from '@/components/billing/upgrade-prompt';
import type { FrontendConnectedApp } from '@/lib/services/connectedApps';

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export const ConnectedAppsSection = ({
  available,
  connectorUrl,
  apps,
}: {
  /** the plan includes the connector */
  available: boolean;
  connectorUrl: string;
  apps: FrontendConnectedApp[];
}): React.ReactElement => {
  const router = useRouter();
  const [selected, setSelected] = useState<FrontendConnectedApp | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDisconnect = async (): Promise<void> => {
    if (!selected) return;
    setPending(true);
    setError(null);
    const res = await deleteJSON(`/api/settings/connected-apps/${selected.id}`);
    setPending(false);
    setConfirmOpen(false);
    if (!res.ok) {
      setError(`Could not disconnect ${selected.name}. Try again.`);
      return;
    }
    router.refresh();
  };

  return (
    <div className="bg-paper-raised rounded-card p-5">
      <h2 className="font-display text-section">Claude connector</h2>
      <p className="text-ink-muted mt-1 text-sm">
        Ask Claude about your spending, budgets and trends. It can read your data, not change it.
      </p>

      {available ? (
        <div className="mt-3.5 text-sm">
          <p>In Claude, add a custom connector with this address:</p>
          <code className="bg-paper-sunk rounded-control mt-2 block px-3 py-2 break-all select-all">
            {connectorUrl}
          </code>
        </div>
      ) : (
        <UpgradePrompt compact className="mt-3.5" title="The Claude connector is part of Plus." />
      )}

      {apps.length > 0 && (
        <ul className="mt-3.5">
          {apps.map((app) => (
            <li key={app.id} className="ledger-row flex items-center gap-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{app.name}</div>
                <div className="text-ink-muted mt-0.5 text-xs">
                  Connected {DATE_FORMAT.format(new Date(app.connectedAt))}
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                aria-label={`Disconnect ${app.name}`}
                onClick={() => {
                  setSelected(app);
                  setConfirmOpen(true);
                }}
              >
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && <FormError className="mt-3">{error}</FormError>}

      <ConfirmDialog
        open={confirmOpen}
        title={`Disconnect ${selected?.name ?? 'app'}?`}
        description="It stops being able to read your data right away. You can connect it again later."
        confirmLabel="Disconnect"
        danger={false}
        pending={pending}
        onConfirm={handleDisconnect}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
