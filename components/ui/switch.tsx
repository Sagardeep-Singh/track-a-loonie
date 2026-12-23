import { cn } from '@/lib/cn';

/**
 * An on/off toggle with its label. Underneath it's a real checkbox (with the
 * switch role) laid transparently over the track, so labels, keyboard focus,
 * forms and `getByLabel(...).check()` all keep working as they did.
 */
export const Switch = ({
  checked,
  onCheckedChange,
  disabled,
  className,
  children,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement => (
  <label
    className={cn(
      'text-ink flex items-center gap-2.5 text-sm',
      disabled && 'text-ink-muted',
      className,
    )}
  >
    <span className="relative inline-flex h-5 w-9 shrink-0">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onCheckedChange(e.target.checked)}
        className="peer absolute inset-0 z-10 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className="border-control peer-checked:border-ink peer-checked:bg-ink peer-focus-visible:outline-iris pointer-events-none h-full w-full rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:opacity-50"
      />
      <span
        aria-hidden="true"
        className="bg-control peer-checked:bg-on-ink pointer-events-none absolute top-[3px] left-[3px] size-3.5 rounded-full transition-[left] peer-checked:left-[19px] motion-reduce:transition-none"
      />
    </span>
    <span>{children}</span>
  </label>
);
