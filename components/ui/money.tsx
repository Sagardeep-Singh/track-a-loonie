import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/cn';

export const Money = ({
  value,
  tone,
  className,
}: {
  value: string | number;
  tone?: 'income' | 'expense' | 'neutral';
  className?: string;
}): React.ReactElement => {
  const negative = Number(value) < 0;
  const signed = Number(value) !== 0;
  const resolvedTone = tone ?? (negative ? 'expense' : 'neutral');
  const toneClass =
    resolvedTone === 'income' ? 'text-sky' : resolvedTone === 'expense' ? 'text-rose' : 'text-ink';

  return (
    <span className={cn('font-money tabular-nums', toneClass, className)}>
      {signed && resolvedTone === 'expense' && '-'}
      {signed && resolvedTone === 'income' && '+'}
      {formatMoney(Math.abs(Number(value)))}
    </span>
  );
};
