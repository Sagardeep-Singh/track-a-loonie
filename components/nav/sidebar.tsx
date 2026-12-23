import { LogOut } from 'lucide-react';
import { signOutAction } from '@/lib/auth/actions';
import { SidebarNav } from '@/components/nav/sidebar-nav';
import { LogoMark } from '@/components/ui/logo-mark';
import { AddTransactionLink } from '@/components/transactions/add-transaction-link';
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
      className="bg-lake sticky top-0 hidden h-screen w-60 shrink-0 flex-col px-4 py-6.5 text-white lg:flex"
    >
      <div className="font-display mb-5.5 flex items-center gap-2 px-2 text-lg font-semibold tracking-tight">
        <LogoMark size={26} />
        trackaloonie
      </div>
      <AddTransactionLink variant="gold" className="mb-5" />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <SidebarNav items={navItems} tone="lake" />
      </div>

      <div className="border-lake-line mt-auto shrink-0 border-t pt-6">
        <div className="px-1">
          {accounts.length > 0 && (
            <div className="text-lake-muted text-xs font-semibold">Accounts</div>
          )}
          {accounts.slice(0, 3).map((account, i) => (
            <div
              key={account.id}
              className={
                i < Math.min(accounts.length, 3) - 1
                  ? 'border-lake-line flex items-baseline justify-between gap-2 border-b py-2.5'
                  : 'flex items-baseline justify-between gap-2 py-2.5'
              }
            >
              <span className="truncate text-sm">{account.name}</span>
              <span className="text-lake-muted font-mono text-xs">
                {formatMoney(account.balance)}
              </span>
            </div>
          ))}
          <form action={signOutAction} className="pt-3.5">
            <button
              type="submit"
              className="text-lake-muted inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded text-sm transition-colors duration-150 hover:text-white"
            >
              <LogOut size={14} />
              Sign out
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
};
