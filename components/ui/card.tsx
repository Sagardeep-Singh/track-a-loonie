import { cn } from '@/lib/cn';

export const Card = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}): React.ReactElement => (
  <div className={cn('bg-paper-raised rounded-card p-5.5', className)}>{children}</div>
);
