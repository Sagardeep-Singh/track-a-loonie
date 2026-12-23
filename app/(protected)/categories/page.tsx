import { getServerAuthSession } from '@/lib/auth/session';
import { listCategories } from '@/lib/services/categories';
import { ScreenHeader } from '@/components/nav/screen-header';
import { CategoriesView } from '@/components/categories/categories-view';

const CategoriesPage = async (): Promise<React.ReactElement> => {
  const session = await getServerAuthSession();
  const categories = await listCategories(session!.user.id);

  return (
    <div className="animate-[fade-up_0.3s_ease-out]">
      <ScreenHeader
        title="Categories"
        description="What your spending is grouped by. Start with these or make your own."
      />
      <CategoriesView initialCategories={categories} />
    </div>
  );
};

export default CategoriesPage;
