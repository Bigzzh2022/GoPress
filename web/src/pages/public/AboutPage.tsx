import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../../app/hooks';
import { MarkdownContent } from '../../components/MarkdownContent';
import { FfIcon, type IconName } from '../../components/firefly/Icon';
import { useSiteConfig } from '../../config/site-context';
import { resolveSocialHref } from '../../utils/firefly';

export default function AboutPage() {
  useDocumentTitle('关于我');
  const { profile, theme, contactEmail } = useSiteConfig();
  const name = profile?.name || 'GoPress';
  const bio = profile?.bio || '';

  return (
    <>
      <section className="ff-card ff-about-hero">
        <div className="ff-about-avatar">
          <img src={profile?.avatar || '/firefly/avatar.avif'} alt={`${name} 的头像`} />
        </div>
        <div>
          <h1>{name}</h1>
          {bio && <p>{bio}</p>}
          <div className="ff-about-links">
            {theme.social_links.map((link) => {
              const href = resolveSocialHref(link, contactEmail);
              return (
                <a
                  key={link.name}
                  className="ff-profile-link"
                  href={href}
                  target={href.startsWith('http') ? '_blank' : undefined}
                  rel={href.startsWith('http') ? 'noreferrer noopener' : undefined}
                >
                  <FfIcon name={link.icon as IconName} size={17} />
                  {link.name}
                </a>
              );
            })}
            {theme.features.archive && (
              <Link className="ff-profile-link" to="/archive">
                <FfIcon name="archive" size={17} />
                文章归档
              </Link>
            )}
          </div>
        </div>
      </section>

      <article className="ff-card ff-about-body">
        <MarkdownContent content={theme.about_content} className="ff-markdown" />
      </article>
    </>
  );
}
