import {
  LayoutDashboard,
  Receipt,
  Tag,
  PiggyBank,
  TrendingUp,
  Wallet,
  ListFilter,
  Settings,
  Download,
} from 'lucide-react';
import type { SidebarNavItem } from '@/components/nav/sidebar-nav';
import type { NavCounts } from '@/lib/services/nav';

const navIconClassName = 'size-4 shrink-0';

const trends = {
  href: '/trends',
  label: 'Trends',
  icon: <TrendingUp className={navIconClassName} />,
};
const accounts = {
  href: '/accounts',
  label: 'Accounts',
  icon: <Wallet className={navIconClassName} />,
};
/** Setting things up, below the screens for day-to-day money. */
const tools: SidebarNavItem[] = [
  {
    href: '/import',
    label: 'Import',
    icon: <Download className={navIconClassName} />,
    startsGroup: true,
  },
  { href: '/rules', label: 'Rules', icon: <ListFilter className={navIconClassName} /> },
  { href: '/settings', label: 'Settings', icon: <Settings className={navIconClassName} /> },
];

/** The full nine-item primary nav, rendered in the desktop sidebar. */
export const buildSidebarItems = (counts: NavCounts): SidebarNavItem[] => [
  {
    href: '/dashboard',
    label: 'Overview',
    icon: <LayoutDashboard className={navIconClassName} />,
  },
  {
    href: '/transactions',
    label: 'Transactions',
    icon: <Receipt className={navIconClassName} />,
  },
  {
    href: '/categorize',
    label: 'Categorize',
    icon: <Tag className={navIconClassName} />,
    // Hidden at zero: the badge is a call to action, not a stat.
    badge: counts.categorize > 0 ? counts.categorize : undefined,
  },
  {
    href: '/budgets',
    label: 'Budgets',
    icon: <PiggyBank className={navIconClassName} />,
  },
  accounts,
  trends,
  ...tools,
];

/** The five items without a slot in the mobile bottom nav, shown in its "More" modal. */
export const buildMoreItems = (): SidebarNavItem[] => [accounts, trends, ...tools];
