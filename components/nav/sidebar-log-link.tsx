'use client';

import { usePathname } from 'next/navigation';
import { AddTransactionLink } from '@/components/transactions/add-transaction-link';

/** screens with their own "Log a transaction" button in the header */
const HAS_OWN_BUTTON = ['/dashboard', '/transactions'];

export const SidebarLogLink = (): React.ReactElement | null =>
  HAS_OWN_BUTTON.includes(usePathname()) ? null : (
    <AddTransactionLink variant="secondary" className="mx-3 mb-4" />
  );
