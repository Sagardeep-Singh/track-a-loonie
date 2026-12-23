import { useId } from 'react';
import { cn } from '@/lib/cn';
import { coinPath, rimMarks, waterLevel } from '@/lib/ui/coin';

const EDGE = coinPath(50, 48);
const INNER_EDGE = coinPath(50, 45);
const FACE = 35.5;
const WAVE = 'M-10 0Q5 -2.4 20 0T50 0T80 0T110 0V110H-10Z';

type CoinProps = {
  /** Share of the coin holding water, 0 to 1. What it stands for is written beside the coin. */
  level: number;
  size?: number;
  /** Red rim, for a budget past its limit. */
  over?: boolean;
  /** One mark per day around the rim, faded once the day is past. */
  days?: { total: number; gone: number };
  className?: string;
};

/**
 * The loonie as a gauge: the water is what's left. Decorative, since the same
 * amount is always in text next to it, so it's hidden from screen readers.
 */
export const Coin = ({
  level,
  size = 40,
  over = false,
  days,
  className,
}: CoinProps): React.ReactElement => {
  const id = useId();
  const water = waterLevel(level);
  // thickness, inner line and marks only read at large sizes
  const large = size >= 100;

  return (
    <svg
      viewBox={large ? '0 0 100 103' : '0 0 100 100'}
      className={cn('block shrink-0', className)}
      style={{ width: size }}
      aria-hidden="true"
      data-testid="coin"
      data-level={water}
    >
      <defs>
        <clipPath id={`${id}face`}>
          <circle cx="50" cy="50" r={FACE} />
        </clipPath>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffdf85" />
          <stop offset="1" stopColor="#c58b1c" />
        </linearGradient>
        <linearGradient id={`${id}gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e2a930" />
          <stop offset="1" stopColor="#f7d272" />
        </linearGradient>
        <linearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17898b" />
          <stop offset="1" stopColor="#0b4f55" />
        </linearGradient>
      </defs>
      {large && <path d={EDGE} transform="translate(0 2.8)" fill="#7d5410" />}
      <path d={EDGE} fill={over ? 'var(--rose)' : large ? `url(#${id}rim)` : 'var(--gold)'} />
      {large && <path d={INNER_EDGE} fill="none" stroke="#a87414" strokeWidth="0.5" />}
      {days && large && (
        <g fill="none" strokeWidth="1.3" strokeLinecap="round">
          <path d={rimMarks(50, 38.4, 42.2, days.total, 0, days.gone)} stroke="#c99326" />
          <path
            d={rimMarks(50, 38.4, 42.2, days.total, days.gone, days.total)}
            stroke={over ? '#ffffff' : '#4a3006'}
          />
        </g>
      )}
      <circle
        cx="50"
        cy="50"
        r={FACE}
        fill={large ? `url(#${id}gold)` : 'var(--paper-raised)'}
        stroke={large ? '#a87414' : 'none'}
        strokeWidth="0.8"
      />
      {water > 0 && (
        <g clipPath={`url(#${id}face)`}>
          <g
            className="coin-water"
            style={{ transform: `translateY(${50 + FACE - 2 * FACE * water}px)` }}
          >
            <path d={WAVE} fill={large ? `url(#${id}water)` : 'var(--water)'} />
          </g>
        </g>
      )}
    </svg>
  );
};
