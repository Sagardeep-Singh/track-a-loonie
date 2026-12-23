import { cn } from '@/lib/cn';

export const ScreenHeader = ({
  title,
  description,
  periodSlot,
  actions,
}: {
  /** Left out when `periodSlot` brings the title itself (Overview). */
  title?: string;
  description?: React.ReactNode;
  /** Period control: under the title on phones, beside it from lg. */
  periodSlot?: React.ReactNode;
  actions?: React.ReactNode;
}): React.ReactElement => (
  // `relative`: on phones the period arrows sit in this header's top right corner
  <div
    className={cn(
      'relative',
      periodSlot
        ? 'lg:flex lg:items-end lg:justify-between lg:gap-6'
        : 'flex items-end justify-between gap-6',
    )}
  >
    <div className="min-w-0">
      <div
        className={
          periodSlot
            ? 'flex min-h-[70px] flex-col items-start justify-center pr-26 lg:min-h-0 lg:flex-row lg:items-center lg:justify-start lg:gap-6 lg:pr-0'
            : undefined
        }
      >
        {title && (
          <h1 className="font-display text-ink text-[29px] leading-[45px] tracking-[-0.015em] min-[350px]:text-[36px]">
            {title}
          </h1>
        )}
        {periodSlot}
      </div>
      {description && (
        <p className="text-ink-muted mt-1.5 max-w-xl text-sm text-pretty">{description}</p>
      )}
    </div>
    {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
  </div>
);
