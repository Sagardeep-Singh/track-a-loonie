'use client';

import { useId } from 'react';
import Link from 'next/link';
import { LayoutGroup, m } from 'framer-motion';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { spring } from '@/lib/motion/tokens';

export type SidebarNavItem = {
  href: string;
  label: string;
  /** A rendered icon element, not a component reference: this crosses a server/client
   * boundary (Sidebar is a server component, SidebarNav is a client component), and only
   * serializable React elements survive that hop, not component types/functions. */
  icon: React.ReactNode;
  badge?: number;
  /** Draws a divider above this item. */
  startsGroup?: boolean;
};

const TONES = {
  page: { active: 'bg-paper-raised', text: 'text-ink-muted hover:text-ink', icons: false },
  sheet: { active: 'bg-paper', text: 'text-ink hover:bg-paper', icons: true },
};

export const SidebarNav = ({
  items,
  tone,
  onNavigate,
}: {
  items: SidebarNavItem[];
  /** `page` in the sidebar, words only; `sheet` in the mobile "More" modal. */
  tone: keyof typeof TONES;
  /** Called when an item is tapped, so the mobile "More" modal can close itself
   * (BottomNav lives in the layout and survives the route change). */
  onNavigate?: () => void;
}): React.ReactElement => {
  const pathname = usePathname();
  // Rendered twice (sidebar and the mobile "More" modal): scoping the
  // indicator's layoutId per instance keeps the two from animating into each other.
  const groupId = useId();
  const styles = TONES[tone];

  return (
    <LayoutGroup id={groupId}>
      <div className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <div
              key={item.href}
              className={item.startsGroup ? 'border-line mt-3 border-t pt-3' : undefined}
            >
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-control relative flex min-h-10 items-center justify-between gap-2 px-3 text-sm transition-colors',
                  active ? 'text-ink' : styles.text,
                  active ? 'font-semibold' : 'font-medium',
                )}
              >
                {/* The active background slides between items as the route changes. */}
                {active && (
                  <m.span
                    layoutId="nav-active"
                    transition={spring.snappy}
                    aria-hidden="true"
                    className={cn('rounded-control absolute inset-0', styles.active)}
                  />
                )}
                <span className="relative flex items-center gap-2.5">
                  {styles.icons && item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    data-testid={`nav-badge-${item.label.toLowerCase()}`}
                    className="relative font-mono"
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            </div>
          );
        })}
      </div>
    </LayoutGroup>
  );
};
