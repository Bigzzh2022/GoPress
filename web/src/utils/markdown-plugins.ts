// 自定义 remark 插件集合：在不启用 skipHtml=false 的前提下，用 mdast → hast 节点扩展支持
// Firefly 文档中的提醒框、剧透文本、GitHub 仓库卡片与安全的视频 iframe 嵌入。

export interface CalloutOptions {
  theme: 'github' | 'obsidian' | 'vitepress' | 'docusaurus';
  pythonAdmonitions: boolean;
}

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
  };
  properties?: Record<string, unknown>;
}

const defaultCalloutTitles: Record<string, string> = {
  note: '提示', tip: '建议', info: '信息', warning: '警告', caution: '注意', important: '重要',
  danger: '危险', success: '成功', failure: '失败', question: '疑问', abstract: '摘要', example: '示例',
  quote: '引用', bug: '缺陷', check: '检查', help: '帮助', hint: '提示',
};

function isCalloutType(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(value);
}

/** 将 Docusaurus ::: 与（可选开启的）Python-Markdown !!!/??? 容器转换为标准块引用提醒框。 */
export function preprocessContainers(source: string, options: CalloutOptions): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inFence = false;
  let fenceMarker = '';

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fenceMatch[1][0];
      } else if (line.trim().startsWith(fenceMarker)) {
        inFence = false;
      }
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    // Docusaurus :::type[title] ... :::
    const colonMatch = line.match(/^\s{0,3}:::\s*([A-Za-z][\w-]*)(?:\[([^\]]*)\]|\s+(.+?))?\s*$/);
    if (colonMatch && isCalloutType(colonMatch[1])) {
      const type = colonMatch[1].toUpperCase();
      const title = colonMatch[2] ?? colonMatch[3] ?? '';
      const bodyLines: string[] = [];
      let depth = 1;
      let j = i + 1;
      for (; j < lines.length; j += 1) {
        const inner = lines[j];
        if (/^\s{0,3}:::+\s*$/.test(inner)) {
          depth -= 1;
          if (depth === 0) break;
        } else if (/^\s{0,3}:::\s*\w/.test(inner)) {
          depth += 1;
        }
        bodyLines.push(inner);
      }
      if (j < lines.length) {
        out.push(`> [!${type}]${title ? ' ' + title : ''}`);
        for (const b of bodyLines) out.push(b.trim() === '' ? '>' : `> ${b}`);
        out.push('');
        i = j;
        continue;
      }
    }

    // Python-Markdown !!! / ??? / ???+ 语法（默认关闭，仅在后台显式开启时转换）。
    if (options.pythonAdmonitions) {
      const pyMatch = line.match(/^\s{0,3}(!!!|\?\?\?\+?)\s+([A-Za-z][\w-]*)(?:\s+"([^"]*)"|\s+'([^']*)'|\s+(.+?))?\s*$/);
      if (pyMatch && isCalloutType(pyMatch[2])) {
        const marker = pyMatch[1];
        const type = pyMatch[2].toUpperCase();
        const title = pyMatch[3] ?? pyMatch[4] ?? pyMatch[5] ?? '';
        const bodyLines: string[] = [];
        let j = i + 1;
        for (; j < lines.length; j += 1) {
          const inner = lines[j];
          if (inner.trim() === '') {
            bodyLines.push('');
            continue;
          }
          if (/^( {4}|\t)/.test(inner)) {
            bodyLines.push(inner.replace(/^( {4}|\t)/, ''));
            continue;
          }
          break;
        }
        const mode = marker.startsWith('???') ? (marker.endsWith('+') ? '|open' : '|closed') : '';
        out.push(`> [!${type}${mode}]${title ? ' ' + title : ''}`);
        for (const b of bodyLines) out.push(b.trim() === '' ? '>' : `> ${b}`);
        out.push('');
        i = j - 1;
        continue;
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

/** 只转换白名单视频域名（YouTube / Bilibili）的 iframe 嵌入，其他裸 HTML 继续由 skipHtml 过滤。 */
export function preprocessVideoIframes(source: string): string {
  const segments = source.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g);
  return segments.map((segment, index) => {
    if (index % 2 === 1) return segment; // 奇数段为围栏代码块，原样保留
    return segment.replace(/<iframe\b[^>]*>(?:\s*<\/iframe>)?/gi, (tag) => {
      const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      if (!srcMatch) return '';
      let src = srcMatch[1].trim();
      if (src.startsWith('//')) src = 'https:' + src;
      try {
        const u = new URL(src);
        const host = u.hostname.toLowerCase();
        const allowed = host === 'www.youtube.com' || host === 'youtube.com'
          || host === 'www.youtube-nocookie.com' || host === 'player.bilibili.com';
        if (!allowed || u.protocol !== 'https:') return '';
        return `\n\n@@FF_VIDEO_EMBED@@${u.toString()}@@END@@\n\n`;
      } catch {
        return '';
      }
    });
  }).join('');
}

function plainTextOf(nodes: MdNode[] | undefined): string {
  if (!nodes) return '';
  return nodes.map((n) => n.value ?? plainTextOf(n.children)).join('');
}

function simpleInlineNodes(text: string): MdNode[] {
  const parts: MdNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parts.push({ type: 'text', value: text.slice(last, m.index) });
    const token = m[0];
    if (token.startsWith('**')) {
      parts.push({ type: 'strong', children: [{ type: 'text', value: token.slice(2, -2) }] });
    } else if (token.startsWith('`')) {
      parts.push({ type: 'inlineCode', value: token.slice(1, -1) });
    } else {
      parts.push({ type: 'emphasis', children: [{ type: 'text', value: token.slice(1, -1) }] });
    }
    last = regex.lastIndex;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}

function transformInlineText(parent: MdNode): void {
  if (!parent.children) return;
  if (parent.type === 'paragraph') {
    const fullText = parent.children
      .map((c) => (c.type === 'break' ? '\n' : c.value ?? plainTextOf(c.children)))
      .join('');
    const trimmed = fullText.trim();
    const ghMatch = trimmed.match(/^::github\{repo=["']([^"']+)["']\}$/);
    if (ghMatch && /^[\w.-]+\/[\w.-]+$/.test(ghMatch[1])) {
      parent.type = 'ffGithub';
      delete parent.value;
      parent.children = [];
      parent.data = { hName: 'ff-github-card', hProperties: { 'data-repo': ghMatch[1] } };
      return;
    }
    const vm = fullText.match(/@@FF_VIDEO_EMBED@@([\s\S]+?)@@END@@/);
    if (vm) {
      parent.type = 'ffVideo';
      delete parent.value;
      parent.children = [];
      parent.data = { hName: 'ff-video-embed', hProperties: { 'data-src': vm[1].trim() } };
      return;
    }
  }
}

function walk(node: MdNode, insideCode = false): void {
  const codeLike = insideCode || node.type === 'code' || node.type === 'inlineCode';
  if (!codeLike) {
    transformInlineText(node);
  }
  if (node.type === 'blockquote' && node.children?.length) {
    const first = node.children[0];
    if (first.type === 'paragraph' && first.children?.length) {
      const full = first.children
        .map((c) => (c.type === 'break' ? '\n' : c.value ?? plainTextOf(c.children)))
        .join('');
      const m = full.match(/^\[!([A-Za-z][A-Za-z0-9_-]*)(?:\|(open|closed))?\][ \t]*([\s\S]*)/);
      if (m) {
        const type = m[1].toLowerCase();
        const mode = m[2] || '';
        const rawRest = m[3];
        let titleText = defaultCalloutTitles[type] || type.toUpperCase();
        let bodyLead = '';
        if (rawRest.startsWith('\n')) {
          bodyLead = rawRest.slice(1).trim();
        } else if (rawRest.trim()) {
          const newlineIdx = rawRest.indexOf('\n');
          if (newlineIdx === -1) {
            titleText = rawRest.trim();
          } else {
            titleText = rawRest.slice(0, newlineIdx).trim() || titleText;
            bodyLead = rawRest.slice(newlineIdx + 1).trim();
          }
        }
        const restBlocks = node.children.slice(1);
        const bodyBlocks = bodyLead
          ? [{ type: 'paragraph', children: simpleInlineNodes(bodyLead) } as MdNode, ...restBlocks]
          : restBlocks;
        node.type = 'ffCallout';
        node.children = bodyBlocks;
        node.data = {
          hName: 'ff-callout',
          hProperties: {
            'data-type': type,
            'data-title': titleText,
            'data-collapsible': mode,
          },
        };
      }
    }
  }
  if (node.children) {
    for (const child of node.children) walk(child, codeLike);
  }
}

/** 将 :spoiler[...]（跳过代码围栏）转成内部标记链接，借助原生 Markdown inline 解析保留内部粗体/代码。 */
export function preprocessSpoilers(source: string): string {
  const segments = source.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g);
  return segments.map((seg, idx) => {
    if (idx % 2 === 1) return seg;
    return seg.replace(/:spoiler\[([^\]]*)\]/g, (_all, inner: string) => `[${inner}](#ff-spoiler)`);
  }).join('');
}

export function createMarkdownPlugin(options: CalloutOptions) {
  return function remarkFireflyExtras() {
    return (tree: MdNode) => {
      walk(tree, false);
    };
  };
}

export { plainTextOf };
