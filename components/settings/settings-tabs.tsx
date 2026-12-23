'use client';

import { useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { cn } from '@/lib/cn';
import { TAB_TRACK, tabClass } from '@/lib/ui/choice';

const TABS = [
  ['account', 'Account'],
  ['preferences', 'Preferences'],
  ['ai', 'AI'],
  ['data', 'Data'],
] as const;

type SettingsTab = (typeof TABS)[number][0];

/**
 * The Settings screen's tabs. The open one is in the URL (`?tab=data`), so a
 * reload or a link lands on it; plain `/settings` opens Account, which is where
 * the Google identity check returns to.
 */
export const SettingsTabs = (panels: Record<SettingsTab, React.ReactNode>): React.ReactElement => {
  const param = useSearchParams().get('tab');
  const current = TABS.find(([key]) => key === param)?.[0] ?? 'account';
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // Not a router navigation: that would load every setting from the server again.
  const open = (tab: SettingsTab): void =>
    window.history.replaceState(null, '', tab === 'account' ? '/settings' : `/settings?tab=${tab}`);

  const handleKeyDown = (event: React.KeyboardEvent, index: number): void => {
    const target = {
      ArrowRight: (index + 1) % TABS.length,
      ArrowLeft: (index - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    open(TABS[target][0]);
    buttons.current[target]?.focus();
  };

  return (
    <>
      <div role="tablist" aria-label="Settings" className={cn(TAB_TRACK, 'mt-6.5')}>
        {TABS.map(([key, label], index) => (
          <button
            key={key}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`settings-tab-${key}`}
            aria-controls={`settings-panel-${key}`}
            aria-selected={current === key}
            tabIndex={current === key ? 0 : -1}
            onClick={() => open(key)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(tabClass(current === key, true), 'flex-auto')}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Every panel stays mounted, so switching tabs keeps what was typed. */}
      {TABS.map(([key]) => (
        <div
          key={key}
          role="tabpanel"
          id={`settings-panel-${key}`}
          aria-labelledby={`settings-tab-${key}`}
          hidden={current !== key}
          className="mt-4 flex flex-col gap-4"
        >
          {panels[key]}
        </div>
      ))}
    </>
  );
};
