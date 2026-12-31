import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { cn } from '@/lib/cn';

/** Points at the in-app checkout. Plain link, so it works in server and client trees. */
export const UpgradeLink = ({
  className,
  children = 'Upgrade to Plus',
}: {
  className?: string;
  children?: React.ReactNode;
}): React.ReactElement => (
  <ButtonLink href="/upgrade" icon={Sparkles} className={className}>
    {children}
  </ButtonLink>
);

/**
 * Shown in place of (or next to) something the user's plan doesn't include.
 * `compact` is the inline one-liner for forms and cards.
 */
export const UpgradePrompt = ({
  title,
  description,
  compact = false,
  className,
}: {
  title: string;
  description?: string;
  compact?: boolean;
  className?: string;
}): React.ReactElement =>
  compact ? (
    <p
      role="status"
      className={cn('bg-paper-sunk text-ink-muted rounded-control px-3 py-2 text-sm', className)}
    >
      {title}{' '}
      <Link href="/upgrade" className="text-iris font-medium underline-offset-2 hover:underline">
        Upgrade to Plus
      </Link>
    </p>
  ) : (
    <div
      role="status"
      className={cn('bg-paper-raised rounded-card flex flex-col items-start gap-3 p-6', className)}
    >
      <h2 className="font-display text-section">{title}</h2>
      {description && <p className="text-ink-muted text-sm">{description}</p>}
      <UpgradeLink />
    </div>
  );
