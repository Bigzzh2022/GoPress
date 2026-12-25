/**
 * 判断外部图片是否命中后台配置的防盗链域名（支持 *.example.com 通配符）。
 * 仅对 http(s) 外部图片生效，本地图片不修改 referrer 行为。
 */
export function shouldNoReferrer(rawUrl: string | undefined, domains: string[] | undefined): boolean {
  if (!rawUrl || !domains?.length) return false;
  const value = rawUrl.trim();
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const host = new URL(value).hostname.toLowerCase();
    return domains.some((rule) => {
      const pattern = (rule || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!pattern) return false;
      if (pattern.startsWith('*.')) {
        const suffix = pattern.slice(2);
        return host === suffix || host.endsWith('.' + suffix);
      }
      if (pattern.startsWith('*')) {
        return host.endsWith(pattern.slice(1));
      }
      return host === pattern;
    });
  } catch {
    return false;
  }
}

export interface CodePalette {
  bg: string;
  fg: string;
  keyword: string;
  string: string;
  comment: string;
  number: string;
  title: string;
  tag: string;
  attr: string;
  builtIn: string;
  border: string;
}

export const codePalettes: Record<string, CodePalette> = {
  'one-dark-pro': { bg: '#282c34', fg: '#abb2bf', keyword: '#c678dd', string: '#98c379', comment: '#5c6370', number: '#d19a66', title: '#61afef', tag: '#e06c75', attr: '#d19a66', builtIn: '#e5c07b', border: '#3e4451' },
  'github-dark': { bg: '#0d1117', fg: '#c9d1d9', keyword: '#ff7b72', string: '#a5d6ff', comment: '#8b949e', number: '#79c0ff', title: '#d2a8ff', tag: '#7ee787', attr: '#79c0ff', builtIn: '#ffa657', border: '#30363d' },
  dracula: { bg: '#282a36', fg: '#f8f8f2', keyword: '#ff79c6', string: '#f1fa8c', comment: '#6272a4', number: '#bd93f9', title: '#50fa7b', tag: '#ff79c6', attr: '#50fa7b', builtIn: '#8be9fd', border: '#44475a' },
  monokai: { bg: '#272822', fg: '#f8f8f2', keyword: '#f92672', string: '#e6db74', comment: '#75715e', number: '#ae81ff', title: '#a6e22e', tag: '#f92672', attr: '#a6e22e', builtIn: '#66d9ef', border: '#49483e' },
  'one-light': { bg: '#fafafa', fg: '#383a42', keyword: '#a626a4', string: '#50a14f', comment: '#a0a1a7', number: '#986801', title: '#4078f2', tag: '#e45649', attr: '#986801', builtIn: '#c18401', border: '#e5e5e6' },
  'github-light': { bg: '#ffffff', fg: '#1f2328', keyword: '#cf222e', string: '#0a3069', comment: '#6e7781', number: '#0550ae', title: '#8250df', tag: '#116329', attr: '#0550ae', builtIn: '#953800', border: '#d0d7de' },
};

export function resolveCodePalette(themeName: string, isDark: boolean): CodePalette {
  const known = codePalettes[themeName];
  if (known) return known;
  if (isDark) return codePalettes['one-dark-pro'];
  return codePalettes['one-light'];
}

export const languageBrandColors: Record<string, { color: string; short: string }> = {
  js: { color: '#f7df1e', short: 'JS' }, javascript: { color: '#f7df1e', short: 'JS' },
  ts: { color: '#3178c6', short: 'TS' }, typescript: { color: '#3178c6', short: 'TS' },
  tsx: { color: '#3178c6', short: 'TSX' }, jsx: { color: '#61dafb', short: 'JSX' },
  go: { color: '#00add8', short: 'Go' }, golang: { color: '#00add8', short: 'Go' },
  rust: { color: '#dea584', short: 'Rs' }, rs: { color: '#dea584', short: 'Rs' },
  python: { color: '#3776ab', short: 'Py' }, py: { color: '#3776ab', short: 'Py' },
  java: { color: '#b07219', short: 'J' }, kotlin: { color: '#a97bff', short: 'Kt' },
  c: { color: '#555555', short: 'C' }, cpp: { color: '#f34b7d', short: 'C++' }, 'c++': { color: '#f34b7d', short: 'C++' },
  csharp: { color: '#178600', short: 'C#' }, cs: { color: '#178600', short: 'C#' },
  html: { color: '#e34f26', short: '<>' }, css: { color: '#563d7c', short: '#' }, scss: { color: '#c6538c', short: 'S' },
  bash: { color: '#89e051', short: '$' }, sh: { color: '#89e051', short: '$' }, shell: { color: '#89e051', short: '$' },
  sql: { color: '#e38c00', short: 'SQL' }, json: { color: '#cbcb41', short: '{}' }, yaml: { color: '#cb171e', short: 'Y' },
  yml: { color: '#cb171e', short: 'Y' }, md: { color: '#519aba', short: 'M↓' }, markdown: { color: '#519aba', short: 'M↓' },
  php: { color: '#777bb4', short: 'php' }, ruby: { color: '#701516', short: 'Rb' },
};
