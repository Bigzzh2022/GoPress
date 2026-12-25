/** 按 IANA 时区格式化日期时间（Intl.DateTimeFormat 原生支持，无需额外依赖）。 */
export function formatInTimezone(
  value: string | null | undefined,
  timezone: string | undefined,
  pattern: 'date' | 'datetime' | 'longDate' = 'datetime',
): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const tz = timezone && timezone.trim() ? timezone.trim() : 'Asia/Shanghai';
  try {
    if (pattern === 'date') {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
      const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
      return `${get('year')}-${get('month')}-${get('day')}`;
    }
    if (pattern === 'longDate') {
      return new Intl.DateTimeFormat('zh-CN', { timeZone: tz, year: 'numeric', month: 'long', day: 'numeric' }).format(date);
    }
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
  } catch {
    return date.toLocaleString('zh-CN');
  }
}

/** 计算指定时间在对应 IANA 时区下的时区标识（如 UTC+8）。 */
export function timezoneOffsetLabel(value: string | null | undefined, timezone: string | undefined): string {
  const tz = timezone && timezone.trim() ? timezone.trim() : 'Asia/Shanghai';
  const date = value ? new Date(value) : new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(date);
    const raw = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    if (!raw) return 'UTC';
    if (!raw || raw === 'GMT' || raw === 'UTC' || /^GMT[+-]0+(:00)?$/.test(raw)) return 'UTC';
    return raw.replace(/^GMT/, 'UTC');
  } catch {
    return 'UTC';
  }
}
