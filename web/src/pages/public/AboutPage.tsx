import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { blogApi } from '../../api/blog';
import { useDocumentTitle } from '../../app/hooks';
import { FfIcon, type IconName } from '../../components/firefly/Icon';
import { profileConfig, siteConfig } from '../../config/firefly';

export default function AboutPage() {
  useDocumentTitle('关于我');
  const profileQuery = useQuery({ queryKey: ['public', 'profile'], queryFn: blogApi.profile });
  const settingsQuery = useQuery({
    queryKey: ['public', 'settings'],
    queryFn: blogApi.settings,
    staleTime: 5 * 60 * 1000,
  });
  const profile = profileQuery.data;
  const name = profile?.name || profileConfig.name;
  const bio = profile?.bio || profileConfig.bio;
  const avatar = profile?.avatar || profileConfig.avatar;
  const email = settingsQuery.data?.contact_email;
  const siteName = settingsQuery.data?.site_name || siteConfig.title;

  return (
    <>
      <section className="ff-card ff-about-hero">
        <div className="ff-about-avatar">
          <img src={avatar} alt={`${name} 的头像`} />
        </div>
        <div>
          <h1>{name}</h1>
          <p>{bio}</p>
          <div className="ff-about-links">
            {profileConfig.links.map((link) => (
              <a
                key={link.name}
                className="ff-profile-link"
                href={link.icon === 'mail' && email ? `mailto:${email}` : link.url}
                target={link.url.startsWith('http') ? '_blank' : undefined}
                rel={link.url.startsWith('http') ? 'noreferrer noopener' : undefined}
              >
                <FfIcon name={link.icon as IconName} size={17} />
                {link.name}
              </a>
            ))}
            <Link className="ff-profile-link" to="/archive">
              <FfIcon name="archive" size={17} />
              文章归档
            </Link>
          </div>
        </div>
      </section>

      <article className="ff-card ff-about-body">
        <h2>关于这个站点</h2>
        <p>
          {siteName} 是一个使用 Go、React 与 MySQL 构建的全栈博客。公开阅读站点采用
          Firefly 主题的视觉语言：横幅壁纸、玻璃拟态导航栏、个人资料侧栏、卡片式文章列表，
          以及覆盖归档、分类、标签和搜索的完整阅读路径。
        </p>
        <p>
          这里记录真实的工程实践：一次故障的排查过程、一个架构取舍的来龙去脉，
          或是一个让代码更清晰的微小决定。内容不追逐更新频率，只希望经得起回看。
        </p>

        <h2>我在做什么</h2>
        <ul>
          <li>用 Go 构建可维护的后端服务，关注边界、可观测性与失败处理。</li>
          <li>把前端当作产品来打磨，重视可访问性、响应式与阅读体验。</li>
          <li>持续写作与复盘，让经验可以被检索、被讨论，也被时间检验。</li>
        </ul>

        <h2>联系我</h2>
        <p>
          如果你对文章内容有疑问，或者想聊聊工程实践，欢迎
          {email ? (
            <>
              {' '}
              <a href={`mailto:${email}`}>发送邮件</a>{' '}
            </>
          ) : (
            ' 通过侧边栏的链接'
          )}
          与我联系。
        </p>
      </article>
    </>
  );
}
