'use client';

import { useState } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/field';
import { fromDateKey, toDateKey, todayDateKey } from '@/lib/date';

type Preset = 'WEEK' | 'MONTH' | 'SIX_MONTHS' | 'CUSTOM';

const PRESETS: [Preset, string][] = [
  ['WEEK', 'Week'],
  ['MONTH', 'Month'],
  ['SIX_MONTHS', '6 months'],
  ['CUSTOM', 'Custom range'],
];

/** "today" is the viewer's calendar day (a UTC today is already tomorrow on
 * a Canadian evening); from there the arithmetic runs on UTC-midnight
 * calendar dates (see lib/format.ts) so nothing shifts by a day. */
const presetFrom = (preset: Exclude<Preset, 'CUSTOM'>, todayKey: string): string => {
  const from = fromDateKey(todayKey)!;
  if (preset === 'WEEK') from.setUTCDate(from.getUTCDate() - 7);
  if (preset === 'MONTH') from.setUTCMonth(from.getUTCMonth() - 1);
  if (preset === 'SIX_MONTHS') from.setUTCMonth(from.getUTCMonth() - 6);
  return toDateKey(from);
};

/** First and last day of the calendar month holding `dateKey`, or null for
 * a missing or malformed key. */
const monthOf = (dateKey: string | null): { from: string; to: string } | null => {
  const date = dateKey ? fromDateKey(dateKey) : null;
  if (!date) return null;
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  return { from: toDateKey(first), to: toDateKey(last) };
};

export const MatchTransfersDialog = ({
  open,
  onClose,
  onConfirm,
  pending,
  viewFrom,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (range: { from: Date; to: Date }) => void;
  pending: boolean;
  /** start (yyyy-mm-dd) of the period the transactions list is showing */
  viewFrom: string | null;
}): React.ReactElement => {
  // "Month" is the month the list is showing (so picking November and
  // matching covers November), or the last month when no period is picked.
  // Re-seeded fresh on every open by the caller remounting this component
  // (`key`), matching this codebase's existing dialog-draft convention.
  const [preset, setPreset] = useState<Preset>('MONTH');
  const today = todayDateKey();
  const viewedMonth = monthOf(viewFrom);
  const [customFrom, setCustomFrom] = useState(viewedMonth?.from ?? presetFrom('MONTH', today));
  const [customTo, setCustomTo] = useState(viewedMonth?.to ?? today);

  const customRangeValid = customFrom !== '' && customTo !== '' && customFrom <= customTo;
  const canConfirm = preset !== 'CUSTOM' || customRangeValid;

  const handleConfirm = (): void => {
    if (!canConfirm) return;
    if (preset === 'MONTH' && viewedMonth) {
      const from = fromDateKey(viewedMonth.from);
      const to = fromDateKey(viewedMonth.to);
      if (from && to) onConfirm({ from, to });
      return;
    }
    const toKey = preset === 'CUSTOM' ? customTo : todayDateKey();
    const fromKey = preset === 'CUSTOM' ? customFrom : presetFrom(preset, toKey);
    const from = fromDateKey(fromKey);
    const to = fromDateKey(toKey);
    if (from && to) onConfirm({ from, to });
  };

  return (
    <Modal open={open} onClose={onClose} title="Match transfers" className="max-w-sm">
      <p className="text-ink-muted text-sm">
        Look for transfer pairs dated within this range. Wider ranges take longer to scan.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {PRESETS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setPreset(value)}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium ${
              preset === value
                ? 'bg-ink text-paper-raised border-ink'
                : 'border-line text-ink bg-paper-raised'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {preset === 'CUSTOM' && (
        <div className="mt-4">
          <Label htmlFor="match-transfers-from">Date range</Label>
          <div className="flex items-center gap-2">
            <Input
              id="match-transfers-from"
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
            <span className="text-ink-muted text-xs">to</span>
            <Input
              id="match-transfers-to"
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
            />
          </div>
          {!customRangeValid && (
            <p className="text-rose mt-1.5 text-xs">Pick a start date on or before the end date.</p>
          )}
        </div>
      )}

      <div className="mt-6 flex justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button type="button" onClick={handleConfirm} disabled={!canConfirm} loading={pending}>
          Match transfers
        </Button>
      </div>
    </Modal>
  );
};
