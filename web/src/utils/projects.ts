export const projectStatusOrder = ['planning', 'developing', 'published', 'archived'] as const;

const knownMeta: Record<string, { label: string; tone: string; icon: string }> = {
  planning: { label: '计划中', tone: 'slate', icon: 'clock' },
  developing: { label: '开发中', tone: 'amber', icon: 'code' },
  published: { label: '已发布', tone: 'green', icon: 'checkCircle' },
  archived: { label: '已归档', tone: 'gray', icon: 'archive' },
};

export function projectStatusMeta(status: string): { label: string; tone: string; icon: string; known: boolean } {
  const found = knownMeta[status];
  if (found) return { ...found, known: true };
  return { label: status || '未知状态', tone: 'neutral', icon: 'tag', known: false };
}
