// A dumb, presentational button — all fetch/state ownership lives in
// categorize-view.tsx per its existing pattern (confirm/skip are owned by the
// parent too, rows just call back up).
'use client';

import { useId } from 'react';
import { Loader2, Sparkles } from 'lucide-react';

export type SuggestAiButtonState = 'idle' | 'loading' | 'error' | 'unavailable';

export const SuggestAiButton = ({
  state,
  disabledReason,
  onClick,
}: {
  state: SuggestAiButtonState;
  // Non-null only when the button is disabled for a reason the user can act
  // on (no key configured, disclosure pending, daily cap hit). Rendered as
  // visible text via aria-describedby, not a title-attribute tooltip — this
  // codebase has no tooltip primitive.
  disabledReason: string | null;
  onClick: () => void;
}): React.ReactElement => {
  const disabled = state === 'loading' || state === 'unavailable' || disabledReason !== null;
  const hintId = useId();

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-describedby={disabledReason ? hintId : undefined}
        aria-busy={state === 'loading'}
        className="border-control text-ink hover:border-ink rounded-control inline-flex min-h-11 items-center gap-1.5 border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-9"
      >
        {state === 'loading' ? (
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles size={14} aria-hidden="true" />
        )}
        {state === 'loading' ? 'Asking…' : 'Suggest with AI'}
      </button>
      {disabledReason && (
        <span id={hintId} className="text-ink-muted text-xs">
          {disabledReason}
        </span>
      )}
    </>
  );
};
