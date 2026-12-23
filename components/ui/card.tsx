import { cn } from '@/lib/cn';

export const Card = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}): React.ReactElement => (
  <div className={cn('border-line bg-paper-raised rounded-2xl border p-5.5', className)}>
    {children}
  </div>
);
