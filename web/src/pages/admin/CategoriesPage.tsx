import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Card, Input, Table } from 'antd';
import { FolderOutlined, SearchOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';

import { adminApi } from '../../api/admin';
import { useDocumentTitle } from '../../app/hooks';
import type { Category } from '../../types';

export default function CategoriesPage() {
  useDocumentTitle('分类概览');
  const [keyword, setKeyword] = useState('');
  const categoriesQuery = useQuery({ queryKey: ['admin', 'categories'], queryFn: adminApi.categories });

  const total = useMemo(
    () => (categoriesQuery.data || []).reduce((sum, item) => sum + item.post_count, 0),
    [categoriesQuery.data],
  );
  const items = useMemo(() => {
    const list = [...(categoriesQuery.data || [])].sort((left, right) => right.post_count - left.post_count);
    const query = keyword.trim().toLowerCase();
    return query ? list.filter((item) => item.name.toLowerCase().includes(query)) : list;
  }, [categoriesQuery.data, keyword]);

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p>ORGANIZE YOUR IDEAS</p>
          <h1>分类概览</h1>
          <span>分类由文章 frontmatter 自动聚合，这里只做查看与筛选。</span>
        </div>
        <span className="admin-count-chip">{items.length} 个分类 · {total} 篇文章</span>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="分类来源"
        description="在文章编辑页填写「所属分类」即可创建或调整分类；同一个分类名会自动聚合。删除文章中的分类名即可让该分类消失。"
      />

      <Card className="admin-table-card">
        <div className="table-filters is-compact">
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索分类名称"
            prefix={<SearchOutlined />}
            allowClear
          />
        </div>
        <Table<Category>
          rowKey="name"
          dataSource={items}
          loading={categoriesQuery.isLoading}
          pagination={false}
          scroll={{ x: 620 }}
          locale={{ emptyText: '还没有分类，去文章里填写分类名吧' }}
          columns={[
            {
              title: '分类', dataIndex: 'name',
              render: (name: string) => (
                <div className="taxonomy-name">
                  <span><FolderOutlined /></span>
                  <div><strong>{name}</strong><small>由文章自动聚合</small></div>
                </div>
              ),
            },
            {
              title: '文章数', dataIndex: 'post_count', width: 120,
              render: (count: number) => `${count} 篇`,
            },
            {
              title: '占比', width: 220,
              render: (_, item) => {
                const percent = total > 0 ? Math.round((item.post_count / total) * 100) : 0;
                return (
                  <div className="taxonomy-share">
                    <span style={{ width: `${percent}%` }} />
                    <small>{percent}%</small>
                  </div>
                );
              },
            },
            {
              title: '操作', key: 'actions', width: 140,
              render: (_, item) => (
                <Link to={`/admin/posts?category=${encodeURIComponent(item.name)}`}>查看文章</Link>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
