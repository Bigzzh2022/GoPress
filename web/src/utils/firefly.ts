import dayjs from 'dayjs';
import { readingTime } from './markdown';

export function formatDate(value?: string | null, template = 'YYYY-MM-DD') {
  if (!value) return '';
  return dayjs(value).format(template);
}

export function formatMonthDay(value?: string | null) {
  return formatDate(value, 'MM-DD');
}

export function countWords(text: string) {
  const plain = text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return 0;
  const chinese = plain.match(/[\u3400-\u9fff]/g)?.length || 0;
  const latin = plain.replace(/[\u3400-\u9fff]/g, ' ').split(/\s+/).filter(Boolean).length;
  return chinese + latin;
}

export function postWordCount(post: { content_md?: string; excerpt?: string }) {
  return countWords(post.content_md || post.excerpt || '');
}

/** 早期保存的 RSS 链接指向 /archive，这里统一纠正为真实订阅源。 */
export function resolveSocialHref(link: { icon: string; url: string }, contactEmail?: string) {
  if (link.icon === 'mail' && contactEmail && (!link.url || link.url === 'mailto:')) {
    return `mailto:${contactEmail}`;
  }
  if (link.icon === 'rss' && link.url === '/archive') return '/api/v1/feed.xml';
  return link.url || '#';
}

export function postReadingMinutes(post: { content_md?: string; excerpt?: string }) {
  return readingTime(post.content_md || post.excerpt || '');
}

export function daysSince(date: string) {
  const start = dayjs(date);
  if (!start.isValid()) return 0;
  return Math.max(1, dayjs().diff(start, 'day') + 1);
}

/** 将搜索关键词在文本中包一层 <mark>，返回安全的 React 片段所需的段落数组。 */
export function splitByKeyword(text: string, keyword: string) {
  const query = keyword.trim();
  if (!query) return [{ text, match: false }];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: part.toLowerCase() === query.toLowerCase() }));
}
