import { cn } from '@/lib/cn';
import type { BudgetStatus } from '@/lib/ui/budget-status';
import { ringFill, ringPath, ringStroke } from '@/lib/ui/ring';

const STATUS_STROKE: Record<BudgetStatus, string> = {
  fine: 'stroke-sky',
  close: 'stroke-brass',
  over: 'stroke-rose',
};

type RingProps = {
  /** Share used (or saved, for a goal), 0 to 1. */
  share: number;
  status?: BudgetStatus;
  size?: number;
  className?: string;
  /** Text in the middle, for the large sizes. */
  children?: React.ReactNode;
};

/**
 * The loonie's 11-sided outline, filled clockwise from the top by the share
 * used. The drawing is hidden from screen readers, so the amount is always
 * written beside it or inside it.
 */
export const Ring = ({
  share,
  status = 'fine',
  size = 28,
  className,
  children,
}: RingProps): React.ReactElement => {
  const stroke = ringStroke(size);
  const path = ringPath(50, 49.5 - stroke / 2);
  const filled = ringFill(share);

  return (
    <span
      className={cn('relative inline-grid aspect-square shrink-0 place-items-center', className)}
      style={{ width: size }}
      data-testid="ring"
      data-filled={Math.round(filled)}
    >
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 size-full"
        fill="none"
        strokeWidth={stroke}
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={path} className="stroke-paper-sunk" />
        {filled > 0 && (
          <path
            d={path}
            className={cn('ring-fill', STATUS_STROKE[status])}
            // a full ring closes its corners; a dash would leave a notch at the top
            {...(filled < 100 && {
              pathLength: 100,
              strokeDasharray: `${filled.toFixed(1)} 100`,
              style: { '--filled': filled } as React.CSSProperties,
            })}
          />
        )}
      </svg>
      {children && <span className="relative text-center">{children}</span>}
    </span>
  );
};

/** The one amount inside the large ring, with what it stands for under it. */
export const RingAmount = ({
  amount,
  label,
}: {
  amount: string;
  label: string;
}): React.ReactElement => (
  <>
    <span
      className={cn(
        'font-display block leading-none tracking-[-0.02em]',
        // six characters fit at full size: "$1,234"
        amount.length > 6 ? 'text-[36px]' : 'text-[50px] max-sm:text-[44px]',
      )}
    >
      {amount}
    </span>
    <span className="text-ink-muted mt-1.5 block text-sm">{label}</span>
  </>
);
