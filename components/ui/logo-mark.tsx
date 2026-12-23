import { cn } from '@/lib/cn';
import { coinPath } from '@/lib/ui/coin';

const EDGE = coinPath(50, 49);

/** The brand mark: an 11-sided gold coin, half full. Matches app/icon.svg. */
export const LogoMark = ({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}): React.ReactElement => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    className={cn('shrink-0', className)}
    aria-hidden="true"
  >
    <path d={EDGE} fill="#e9b53b" />
    <circle cx="50" cy="50" r="33" fill="#ffffff" />
    <path d="M17 50Q33.5 44 50 50T83 50A33 33 0 0 1 17 50Z" fill="#0f7c80" />
  </svg>
);
