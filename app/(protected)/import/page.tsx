import { ScreenHeader } from '@/components/nav/screen-header';
import { ButtonLink } from '@/components/ui/button';
import { getServerAuthSession } from '@/lib/auth/session';
import { listAccounts } from '@/lib/services/accounts';
import { listCategories } from '@/lib/services/categories';
import { ImportView } from '@/components/import/import-view';

const ImportPage = async (): Promise<React.ReactElement> => {
  const session = await getServerAuthSession();
  const userId = session!.user.id;
  const [accounts, categories] = await Promise.all([listAccounts(userId), listCategories(userId)]);

  return (
    <div className="animate-[fade-up_0.3s_ease-out]">
      <ScreenHeader
        title="Import CSV"
        description="Pick a file from your bank, match its columns and check the rows before they're added."
        actions={
          <ButtonLink href="/import/history" variant="secondary">
            History
          </ButtonLink>
        }
      />
      <ImportView
        // balance-tracked accounts don't take transactions
        accounts={accounts.filter((a) => !a.tracksBalance)}
        categories={categories}
      />
    </div>
  );
};

export default ImportPage;
