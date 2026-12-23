import { cn } from '@/lib/cn';
import { categoryColorVar } from '@/lib/ui/category-color';

/** A transaction's category: its color as a dot, its name in plain ink. */
export const CategoryChip = ({
  name,
  needsCategory = false,
  className,
}: {
  name: string | null;
  /** highlights a missing category the user still has to pick */
  needsCategory?: boolean;
  className?: string;
}): React.ReactElement => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
      name
        ? 'border-line text-ink'
        : needsCategory
          ? 'border-brass/50 bg-brass-soft text-brass-text border-dashed'
          : 'border-line text-ink-muted',
      className,
    )}
  >
    {name && (
      <span
        aria-hidden="true"
        className="size-2 rounded-full"
        style={{ background: categoryColorVar(name) }}
      />
    )}
    {name ?? 'Uncategorized'}
  </span>
);
