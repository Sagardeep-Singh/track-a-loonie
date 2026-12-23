'use client';

import type { ComponentProps } from 'react';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { ButtonLink } from '@/components/ui/button';

/** Opens `?overlay=add` while keeping the current URL's other params. */
export const AddTransactionLink = ({
  className,
  variant,
}: Pick<ComponentProps<typeof ButtonLink>, 'className' | 'variant'>): React.ReactElement => {
  const searchParams = useSearchParams();
  const params = new URLSearchParams(searchParams);
  params.set('overlay', 'add');
  return (
    <ButtonLink href={`?${params.toString()}`} icon={Plus} variant={variant} className={className}>
      Log a transaction
    </ButtonLink>
  );
};
