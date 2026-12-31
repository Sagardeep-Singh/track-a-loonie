'use client';

import Link from 'next/link';
import { usePlan } from '@/components/billing/plan-provider';
import { cn } from '@/lib/cn';

/** The user's plan as a pill that opens Settings. Renders nothing when billing is off. */
export const PlanBadge = ({
  onNavigate,
}: {
  onNavigate?: () => void;
}): React.ReactElement | null => {
  const { plan } = usePlan();
  if (!plan) return null;
  return (
    <Link
      href="/settings"
      onClick={onNavigate}
      aria-label={`${plan.name} plan`}
      data-testid="plan-badge"
      className="focus-visible:outline-iris inline-flex min-h-11 items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2 lg:min-h-8"
    >
      <span
        className={cn(
          'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
          plan.isPaid ? 'bg-ink border-ink text-on-ink' : 'border-control text-ink-muted',
        )}
      >
        {plan.name}
      </span>
    </Link>
  );
};
