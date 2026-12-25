import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchCategories } from '../../lib/api';

export function CategoryBar() {
  const [searchParams] = useSearchParams();
  const active = searchParams.get('category') || '';
  const isActive = (name: string, slug: string) => active === name || active === slug;
  const categoriesQuery = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: fetchCategories,
  });
  const categories = categoriesQuery.data || [];
  if (!categories.length) return null;

  return (
    <nav className="ff-category-bar" aria-label="分类快捷导航">
      <Link className="ff-category-pill" to="/posts" aria-current={!active}>
        全部
      </Link>
      {categories.map((category) => (
        <Link
          key={category.id}
          className="ff-category-pill"
          to={`/posts?category=${encodeURIComponent(category.name)}`}
          aria-current={isActive(category.name, category.slug)}
        >
          {category.name}
          <small>{category.post_count}</small>
        </Link>
      ))}
    </nav>
  );
}
