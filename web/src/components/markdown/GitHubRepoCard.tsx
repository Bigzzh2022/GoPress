import { useEffect, useState } from 'react';
import { Star, GitFork, ExternalLink } from 'lucide-react';

interface RepoData {
  full_name: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  html_url: string;
  owner?: { avatar_url?: string };
}

export function GitHubRepoCard({ repo }: { repo: string }) {
  const [data, setData] = useState<RepoData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!repo) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    fetch(`https://api.github.com/repos/${repo}`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json: RepoData) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [repo]);

  if (!data || failed) {
    return (
      <a className="ff-gh-card is-simple" href={`https://github.com/${repo}`} target="_blank" rel="noreferrer noopener">
        <span className="ff-gh-name">{repo}</span>
        <span className="ff-gh-desc">{failed ? '仓库信息暂未拉取到，点击访问 GitHub 仓库' : '正在获取仓库信息…'}</span>
        <ExternalLink size={15} />
      </a>
    );
  }

  return (
    <a className="ff-gh-card" href={data.html_url} target="_blank" rel="noreferrer noopener">
      {data.owner?.avatar_url && <img src={data.owner.avatar_url} alt="" className="ff-gh-avatar" loading="lazy" referrerPolicy="no-referrer" />}
      <div className="ff-gh-body">
        <strong className="ff-gh-name">{data.full_name}</strong>
        {data.description && <p className="ff-gh-desc">{data.description}</p>}
        <div className="ff-gh-meta">
          {data.language && <span>{data.language}</span>}
          <span><Star size={13} /> {data.stargazers_count}</span>
          <span><GitFork size={13} /> {data.forks_count}</span>
        </div>
      </div>
    </a>
  );
}
