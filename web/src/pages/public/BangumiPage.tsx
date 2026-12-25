import { useDocumentTitle } from '../../app/hooks';
import { CollectionBrowser } from '../../components/CollectionBrowser';

export default function BangumiPage() {
  useDocumentTitle('番组计划');
  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>番组计划</h1>
        <p>记录动画、书籍、音乐与游戏的观看和阅读足迹</p>
      </header>
      <CollectionBrowser source="bangumi" />
    </>
  );
}
