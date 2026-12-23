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
  lake: {
    active: 'bg-white/12',
    activeText: 'text-white',
    text: 'text-lake-muted hover:bg-white/6 hover:text-white',
    divider: 'border-lake-line',
  },
  paper: {
    active: 'bg-iris-soft',
    activeText: 'text-iris',
    text: 'text-ink hover:bg-paper',
    divider: 'border-line',
  },
};

export const SidebarNav = ({
  items,
  tone,
  onNavigate,
}: {
  items: SidebarNavItem[];
  /** `lake` in the green sidebar, `paper` in the mobile "More" modal. */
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
              className={item.startsGroup ? cn('mt-3 border-t pt-3', styles.divider) : undefined}
            >
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-10 items-center justify-between gap-2 rounded-[10px] px-3 text-sm transition-colors',
                  active ? styles.activeText : styles.text,
                  active ? 'font-semibold' : 'font-medium',
                )}
              >
                {/* The active background slides between items as the route changes. */}
                {active && (
                  <m.span
                    layoutId="nav-active"
                    transition={spring.snappy}
                    aria-hidden="true"
                    className={cn('absolute inset-0 rounded-[10px]', styles.active)}
                  />
                )}
                <span className="relative flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    data-testid={`nav-badge-${item.label.toLowerCase()}`}
                    className="bg-gold text-gold-ink relative rounded-full px-1.5 py-0.5 font-mono text-xs font-semibold"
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
