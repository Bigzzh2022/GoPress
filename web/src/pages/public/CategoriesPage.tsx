import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchCategories } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfIcon } from '../../components/firefly/Icon';
import { FfError, FfLoading } from '../../components/firefly/States';

export default function CategoriesPage() {
  useDocumentTitle('分类');
  const categoriesQuery = useQuery({ queryKey: ['public', 'categories'], queryFn: fetchCategories });
  const categories = categoriesQuery.data || [];
  const total = categories.reduce((sum, category) => sum + category.post_count, 0);

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>分类</h1>
        <p>全部分类 · {total} 篇文章</p>
      </header>

      {categoriesQuery.isLoading && <FfLoading cards={3} />}
      {categoriesQuery.isError && (
        <FfError message={getErrorMessage(categoriesQuery.error)} onRetry={() => categoriesQuery.refetch()} />
      )}

      {!!categories.length && (
        <div className="ff-category-grid">
          {categories.map((category) => (
            <Link
              key={category.id}
              className="ff-category-card"
              to={`/posts?category=${encodeURIComponent(category.name)}`}
            >
              <span className="ff-category-icon">
                <FfIcon name="folder" size={26} />
              </span>
              <div>
                <h2 title={category.name}>{category.name}</h2>
                <p>{category.post_count} 篇文章</p>
              </div>
              <FfIcon name="chevronRight" size={20} className="ff-category-arrow" />
            </Link>
          ))}
        </div>
      )}

      {categoriesQuery.data && !categories.length && (
        <div className="ff-feedback">
          <FfIcon name="folder" size={34} />
          <h2>还没有分类</h2>
          <p>在后台创建分类后，这里会自动展示。</p>
        </div>
      )}
    </>
  );
}
