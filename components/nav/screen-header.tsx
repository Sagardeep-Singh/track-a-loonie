export const ScreenHeader = ({
  title,
  description,
  periodSlot,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  /** Period pill + popover, rendered beside the title. */
  periodSlot?: React.ReactNode;
  actions?: React.ReactNode;
}): React.ReactElement => (
  <div className="relative flex items-end justify-between gap-6">
    <div className="min-w-0">
      {/* Wraps so a wide period control (e.g. Trends' range toggle) drops below
          the title at mobile width instead of overflowing the screen. */}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-ink text-[36px] leading-[45px] tracking-[-0.015em]">
          {title}
        </h1>
        {periodSlot}
      </div>
      {description && (
        <p className="text-ink-muted mt-1.5 max-w-xl text-sm text-pretty">{description}</p>
      )}
    </div>
    {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
  </div>
);
