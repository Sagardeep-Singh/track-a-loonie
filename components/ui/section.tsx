import { cn } from '@/lib/cn';

/** A heading, one link and ruled rows, straight on the page. For lists people scan. */
export const Section = ({
  title,
  aside,
  className,
  children,
  ...props
}: {
  title: string;
  /** a link or a short note across from the title */
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
  'data-testid'?: string;
}): React.ReactElement => (
  <section className={cn('min-w-0', className)} {...props}>
    <div className="border-line flex items-baseline justify-between gap-4 border-b pb-3">
      <h2 className="font-display text-section">{title}</h2>
      {aside}
    </div>
    {children}
  </section>
);
