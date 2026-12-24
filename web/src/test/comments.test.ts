import { describe, expect, it } from 'vitest';

import { missingFields } from '../components/CommentSection';
import type { CommentConfig } from '../lib/api';

const base: CommentConfig = {
  enabled: true,
  provider: 'none',
  waline: { serverURL: '' },
  twikoo: { envId: '' },
  giscus: { repo: '', repoId: '', category: '', categoryId: '', mapping: 'pathname', lang: 'zh-CN' },
  disqus: { shortname: '' },
};

describe('评论配置校验', () => {
  it('Waline 缺少服务地址时给出提示项', () => {
    expect(missingFields({ ...base, provider: 'waline' })).toEqual(['Waline 服务地址']);
    expect(missingFields({ ...base, provider: 'waline', waline: { serverURL: 'https://w.example.com' } })).toEqual([]);
  });

  it('Giscus 缺项按顺序列出', () => {
    const config: CommentConfig = { ...base, provider: 'giscus', giscus: { ...base.giscus, repo: 'owner/repo' } };
    expect(missingFields(config)).toEqual(['仓库 ID', '分类', '分类 ID']);
  });

  it('Disqus 与 Twikoo 校验必填项', () => {
    expect(missingFields({ ...base, provider: 'disqus' })).toEqual(['Disqus shortname']);
    expect(missingFields({ ...base, provider: 'twikoo', twikoo: { envId: 'https://t.example.com' } })).toEqual([]);
  });

  it('未启用评论时不需要配置', () => {
    expect(missingFields({ ...base, provider: 'none' })).toEqual([]);
  });
});
