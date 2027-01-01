// tokens.ts — what color a theme token is, read from Libby's own tokens.json.
// Why: a test that asked the page for its colors would agree with whatever the page shows; the
// tokens file is the authority for Libby's look (CLAUDE.md "Design system").
// How it connects: used by accessibility.spec.ts for the page background, the focus ring, the
// error notice, the design page's samples and its logo panels.
import { readFile } from 'node:fs/promises';

const TOKENS = new URL('../../../libs/shared/theme/libby/tokens.json', import.meta.url);

interface Tokens {
  readonly palette: Record<string, string | Record<string, string>>;
  readonly color: Record<string, { light: string; dark: string; role: Role }>;
}

export type Role = 'background' | 'text' | 'ui' | 'decorative';

async function readTokens(): Promise<Tokens> {
  return JSON.parse(await readFile(TOKENS, 'utf8')) as Tokens;
}

/** A palette color (`forest-500`, `white`) as a browser reports computed colors. */
function rgb(tokens: Tokens, name: string): string {
  const [family = '', step = ''] = name.split('-');
  const entry = tokens.palette[family];
  const hex = typeof entry === 'string' ? entry : (entry?.[step] ?? '');
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  return `rgb(${String(r)}, ${String(g)}, ${String(b)})`;
}

/** One semantic color token in each scheme. */
export async function tokenColors(
  token: 'surface' | 'focus' | 'danger-bg',
): Promise<Record<'light' | 'dark', string>> {
  const tokens = await readTokens();
  const value = tokens.color[token];
  return { light: rgb(tokens, value?.light ?? ''), dark: rgb(tokens, value?.dark ?? '') };
}

/** Every semantic color token, by name: its role, and its color in one scheme. */
export async function everyTokenColor(
  scheme: 'light' | 'dark',
): Promise<Record<string, { role: Role; color: string }>> {
  const tokens = await readTokens();
  return Object.fromEntries(
    Object.entries(tokens.color).map(([name, token]) => [
      name,
      { role: token.role, color: rgb(tokens, token[scheme]) },
    ]),
  );
}
