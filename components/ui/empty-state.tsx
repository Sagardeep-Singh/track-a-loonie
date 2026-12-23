import { Coin } from '@/components/ui/coin';

/** A screen or section with nothing in it yet: what goes here and the one way to start. */
export const EmptyState = ({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}): React.ReactElement => (
  <div className="border-line bg-paper-raised mt-4 flex flex-col items-center rounded-2xl border px-5 py-10 text-center">
    <Coin level={0} size={56} />
    <h2 className="font-display mt-4 text-lg font-semibold">{title}</h2>
    <p className="text-ink-muted mt-1.5 max-w-[420px] text-sm text-pretty">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
