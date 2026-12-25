// PlantUML 文本编码：UTF-8 → raw DEFLATE（RFC 1951 stored blocks）→ PlantUML 6-bit 编码。
// 纯同步实现，无外部依赖，可在浏览器、Node 与测试环境一致运行，PlantUML 服务端 Inflater 可直接解压。

const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

function encode6Bit(byte: number): string {
  return alphabet[byte & 0x3f] ?? '0';
}

function encode3Bytes(b1: number, b2: number, b3: number): string {
  const c1 = b1 >> 2;
  const c2 = ((b1 & 0x3) << 4) | (b2 >> 4);
  const c3 = ((b2 & 0xf) << 2) | (b3 >> 6);
  const c4 = b3 & 0x3f;
  return encode6Bit(c1) + encode6Bit(c2) + encode6Bit(c3) + encode6Bit(c4);
}

/** 生成合法的 raw deflate 字节流（stored block 方式，块最大 65535 字节）。 */
export function deflateRawStored(data: Uint8Array): Uint8Array {
  const blocks: number[] = [];
  if (data.length === 0) {
    return new Uint8Array([0x01, 0x00, 0x00, 0xff, 0xff]);
  }
  for (let offset = 0; offset < data.length; offset += 65535) {
    const chunk = data.subarray(offset, Math.min(offset + 65535, data.length));
    const isLast = offset + chunk.length >= data.length;
    blocks.push(isLast ? 0x01 : 0x00); // BFINAL + BTYPE=00，字节边界对齐
    const len = chunk.length;
    const nlen = (~len) & 0xffff;
    blocks.push(len & 0xff, (len >> 8) & 0xff, nlen & 0xff, (nlen >> 8) & 0xff);
    for (let i = 0; i < chunk.length; i += 1) blocks.push(chunk[i]);
  }
  return new Uint8Array(blocks);
}

export function plantumlBase64(compressed: Uint8Array): string {
  let out = '';
  for (let i = 0; i < compressed.length; i += 3) {
    const b1 = compressed[i];
    const b2 = i + 1 < compressed.length ? compressed[i + 1] : 0;
    const b3 = i + 2 < compressed.length ? compressed[i + 2] : 0;
    out += encode3Bytes(b1, b2, b3);
  }
  return out;
}

export function encodePlantUml(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return plantumlBase64(deflateRawStored(bytes));
}

/** 按 Firefly 文档规则注入 !theme（已含 !theme 或 skinparam backgroundColor 时不重复注入）。 */
export function plantumlWithTheme(code: string, theme: string): string {
  const trimmed = (theme || '').trim();
  if (!trimmed) return code;
  if (/!theme\b/i.test(code) || /skinparam\s+backgroundColor/i.test(code)) return code;
  const lines = code.split('\n');
  const startIdx = lines.findIndex((l) => l.trim().startsWith('@start'));
  if (startIdx >= 0) {
    const next = [...lines];
    next.splice(startIdx + 1, 0, `!theme ${trimmed}`);
    return next.join('\n');
  }
  return `@startuml\n!theme ${trimmed}\n${code}\n@enduml`;
}

export function plantumlSvgUrl(server: string, code: string, theme: string): string {
  const base = (server || 'https://www.plantuml.com/plantuml').trim().replace(/\/+$/, '');
  return `${base}/svg/${encodePlantUml(plantumlWithTheme(code, theme))}`;
}
