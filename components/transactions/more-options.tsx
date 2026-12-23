import { ChevronDown } from 'lucide-react';

/** The rarer switches of the transaction forms, closed until one is in use. */
export const MoreOptions = ({
  defaultOpen,
  children,
}: {
  defaultOpen: boolean;
  children: React.ReactNode;
}): React.ReactElement => (
  <details open={defaultOpen} className="group border-control rounded-control border">
    <summary className="text-ink flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
      More options
      <ChevronDown
        size={16}
        className="text-ink-muted transition-transform group-open:rotate-180"
      />
    </summary>
    <div className="flex flex-col gap-4 px-3 pt-1 pb-3.5">{children}</div>
  </details>
);
