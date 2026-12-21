import { useState, type ComponentPropsWithoutRef } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import type { Components } from 'react-markdown';
import { headingId, nodeText } from '../utils/markdown';

function CopyablePre({ children, ...props }: ComponentPropsWithoutRef<'pre'>) {
  const [copied, setCopied] = useState(false);
  const copy = async (event: React.MouseEvent<HTMLButtonElement>) => {
    const text = event.currentTarget.parentElement?.querySelector('pre')?.textContent || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // 浏览器不允许剪贴板写入时保持原样，用户仍可手动选中复制。
    }
  };
  return (
    <div className="md-code-block">
      <button type="button" className="md-code-copy" onClick={copy} aria-label="复制代码">
        {copied ? '已复制' : '复制'}
      </button>
      <pre {...props}>{children}</pre>
    </div>
  );
}

const components: Components = {
  pre: CopyablePre,
  h2: ({ children }) => <h2 id={headingId(nodeText(children))}>{children}</h2>,
  h3: ({ children }) => <h3 id={headingId(nodeText(children))}>{children}</h3>,
  a: ({ href = '', children }) => {
    const external = /^https?:\/\//.test(href);
    return (
      <a href={defaultUrlTransform(href)} target={external ? '_blank' : undefined} rel={external ? 'noreferrer noopener' : undefined}>
        {children}
      </a>
    );
  },
  input: ({ checked, type, ...props }) => type === 'checkbox'
    ? <input {...props} type="checkbox" checked={checked} readOnly disabled aria-label="任务列表项" />
    : <input {...props} type={type} readOnly />,
};

export function MarkdownContent({ content, className = 'article-body' }: { content: string; className?: string }) {
  return (
    <div className={className} data-testid="markdown-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { throwOnError: false, strict: false }],
          [rehypeHighlight, { detect: false, ignoreMissing: true }],
        ]}
        components={components}
        skipHtml
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
