import { ButtonLink } from '@/components/ui/button';
import { AddTransactionLink } from '@/components/transactions/add-transaction-link';

/** The two ways to bring in money movements, held above the phone's bottom nav. */
export const MobileActionBar = (): React.ReactElement => (
  <div
    className="border-line bg-paper-raised fixed inset-x-0 z-20 flex gap-2.5 border-t px-4.5 py-2.5 lg:hidden"
    style={{ bottom: 'calc(60px + env(safe-area-inset-bottom))' }}
  >
    <ButtonLink href="/import" variant="secondary" className="flex-1">
      Import CSV
    </ButtonLink>
    <AddTransactionLink className="flex-[1.3]" />
  </div>
);
