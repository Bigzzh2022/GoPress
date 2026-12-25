import { useDocumentTitle } from '../../app/hooks';
import { CollectionBrowser } from '../../components/CollectionBrowser';

export default function MyAnimeListPage() {
  useDocumentTitle('MyAnimeList');
  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>MyAnimeList</h1>
        <p>Anime & Manga 收藏记录（按动画 / 漫画与观看阅读状态分组）</p>
      </header>
      <CollectionBrowser source="mal" />
    </>
  );
}
