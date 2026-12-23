import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Edit, Remove and the like at the end of a row or card: icon plus word. */
export const RowAction = ({
  icon: Icon,
  danger = false,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  danger?: boolean;
}): React.ReactElement => (
  <button
    type="button"
    className={cn(
      'text-ink-muted inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm transition-colors disabled:opacity-50 lg:min-h-8',
      danger ? 'hover:text-rose' : 'hover:text-iris',
      className,
    )}
    {...props}
  >
    <Icon size={14} />
    {children}
  </button>
);
