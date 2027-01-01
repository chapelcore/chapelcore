// tokens.ts — what color a theme token is, read from Libby's own tokens.json.
// Why: a test that asked the page for its colors would agree with whatever the page shows; the
// tokens file is the authority for Libby's look (CLAUDE.md "Design system").
// How it connects: used by accessibility.spec.ts for the page background, the focus ring and the
// error notice.
import { readFile } from 'node:fs/promises';

const TOKENS = new URL('../../../libs/shared/theme/libby/tokens.json', import.meta.url);

/** One semantic color token in each scheme, as a browser reports computed colors. */
export async function tokenColors(
  token: 'surface' | 'focus' | 'danger-bg',
): Promise<Record<'light' | 'dark', string>> {
  const tokens = JSON.parse(await readFile(TOKENS, 'utf8')) as {
    palette: Record<string, Record<string, string>>;
    color: Record<typeof token, { light: string; dark: string }>;
  };
  const rgb = (name: string): string => {
    const [family = '', step = ''] = name.split('-');
    const hex = tokens.palette[family]?.[step] ?? '';
    const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
    return `rgb(${String(r)}, ${String(g)}, ${String(b)})`;
  };
  return { light: rgb(tokens.color[token].light), dark: rgb(tokens.color[token].dark) };
}
