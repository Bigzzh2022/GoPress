import { useSearchParams } from 'react-router-dom';
import { Alert, Card, Tabs } from 'antd';
import { useDocumentTitle } from '../../app/hooks';
import { DynamicsSection } from '../../components/admin/pages/DynamicsSection';
import { FriendsSection } from '../../components/admin/pages/FriendsSection';
import { AlbumsSection } from '../../components/admin/pages/AlbumsSection';
import { ProjectsSection } from '../../components/admin/pages/ProjectsSection';

const tabKeys = ['dynamic', 'friends', 'albums', 'projects'];

export default function PageContentsPage() {
  useDocumentTitle('页面内容');
  const [searchParams, setSearchParams] = useSearchParams();
  const active = tabKeys.includes(searchParams.get('tab') || '') ? searchParams.get('tab')! : 'dynamic';

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p>PAGE COLLECTIONS</p>
          <h1>页面内容管理</h1>
          <span>集中维护动态、友链、相册与项目页面数据；页面开关仅控制前台展示，不影响此处后台管理。</span>
        </div>
      </div>
      <Alert
        type="info" showIcon style={{ marginBottom: 16 }}
        message="页面数据与页面配置分离"
        description="此页管理具体条目数据（存于 SQLite 数据表）；页面的标题文案、评论开关、排序规则等外观参数在「站点设置 → 页面配置」标签页中修改。书签导航分组和打赏方式请在「站点设置 → 页面配置」中维护。"
      />
      <Card>
        <Tabs
          activeKey={active}
          onChange={(key) => setSearchParams({ tab: key }, { replace: true })}
          items={[
            { key: 'dynamic', label: '动态', children: <DynamicsSection />, forceRender: true },
            { key: 'friends', label: '友链', children: <FriendsSection />, forceRender: true },
            { key: 'albums', label: '相册与照片', children: <AlbumsSection />, forceRender: true },
            { key: 'projects', label: '项目', children: <ProjectsSection />, forceRender: true },
          ]}
        />
      </Card>
    </div>
  );
}
