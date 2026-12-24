import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Card, Input, Table, Tag } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';

import { adminApi } from '../../api/admin';
import { useDocumentTitle } from '../../app/hooks';
import type { Tag as TagType } from '../../types';

export default function TagsPage() {
  useDocumentTitle('标签概览');
  const [keyword, setKeyword] = useState('');
  const tagsQuery = useQuery({ queryKey: ['admin', 'tags'], queryFn: adminApi.tags });

  const items = useMemo(() => {
    const list = [...(tagsQuery.data || [])].sort((left, right) => right.post_count - left.post_count);
    const query = keyword.trim().toLowerCase();
    return query ? list.filter((item) => item.name.toLowerCase().includes(query)) : list;
  }, [tagsQuery.data, keyword]);
  const total = useMemo(() => items.reduce((sum, item) => sum + item.post_count, 0), [items]);

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p>CONNECT THE DOTS</p>
          <h1>标签概览</h1>
          <span>标签由文章 frontmatter 自动聚合，这里只做查看与筛选。</span>
        </div>
        <span className="admin-count-chip">{items.length} 个标签 · 共 {total} 次引用</span>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="标签来源"
        description="在文章编辑页的「文章标签」中填写，多个标签用逗号分隔。标签名相同即自动聚合，删除文章中的标签即可移除。"
      />

      <Card className="admin-table-card">
        <div className="table-filters is-compact">
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索标签"
            prefix={<SearchOutlined />}
            allowClear
          />
        </div>
        <Table<TagType>
          rowKey="name"
          dataSource={items}
          loading={tagsQuery.isLoading}
          pagination={false}
          scroll={{ x: 560 }}
          locale={{ emptyText: '还没有标签，去文章里填写标签吧' }}
          columns={[
            {
              title: '标签', dataIndex: 'name',
              render: (name: string) => <Tag color="orange">#{name}</Tag>,
            },
            {
              title: '文章数', dataIndex: 'post_count', width: 120,
              render: (count: number) => `${count} 篇`,
            },
            {
              title: '操作', key: 'actions', width: 140,
              render: (_, item) => (
                <Link to={`/admin/posts?tag=${encodeURIComponent(item.name)}`}>查看文章</Link>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
