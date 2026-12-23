import { LogOut } from 'lucide-react';
import { signOutAction } from '@/lib/auth/actions';
import { SidebarNav } from '@/components/nav/sidebar-nav';
import { LogoMark } from '@/components/ui/logo-mark';
import { PlanBadge } from '@/components/billing/plan-badge';
import { SidebarLogLink } from '@/components/nav/sidebar-log-link';
import { formatMoney } from '@/lib/format';
import { buildSidebarItems } from '@/lib/nav/items';
import type { FrontendAccount } from '@/lib/services/accounts';
import type { NavCounts } from '@/lib/services/nav';

export const Sidebar = ({
  accounts,
  counts,
}: {
  accounts: FrontendAccount[];
  counts: NavCounts;
}): React.ReactElement => {
  const navItems = buildSidebarItems(counts);

  return (
    <nav
      aria-label="Primary"
      className="bg-paper sticky top-0 hidden h-screen w-60 shrink-0 flex-col py-7.5 pr-1 pl-5 lg:flex"
    >
      <div className="font-display mb-6 flex items-center gap-2.5 px-3 text-[22px] leading-[26px]">
        <LogoMark size={30} />
        trackaloonie
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SidebarNav items={navItems} tone="page" />
      </div>

      <div className="shrink-0 pt-5">
        <SidebarLogLink />
        {accounts.slice(0, 4).map((account) => (
          <div
            key={account.id}
            className="text-ink-muted flex items-baseline justify-between gap-3 px-3 py-1 text-[14px] leading-5"
          >
            <span className="truncate">{account.name}</span>
            <span className="font-mono">{formatMoney(account.balance)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 px-3 pt-3.5">
          <form action={signOutAction}>
            <button
              type="submit"
              className="text-ink-muted hover:text-ink inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded text-[14px] transition-colors duration-150"
            >
              <LogOut size={14} />
              Sign out
            </button>
          </form>
          <PlanBadge />
        </div>
      </div>
    </nav>
  );
};
