// web-build.spec.ts — which of Libby's artwork each built site holds.
// Why: phase-2.md §6.5: the Nazarene logo never appears by default or beside another name. That
// is more than what a page shows: a build without the logo setting must not hold the artwork at
// all, under any name, so it is never published.
// How it connects: reads the two built sites that stack/build-sites.mjs leaves in e2e/.sites/
// (`web` without the setting, `web-logo` with it) and compares their files with
// libs/shared/theme/libby/logo/. No browser is used.
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { SITES_DIR } from '../stack/settings.mjs';

const LOGOS = fileURLToPath(new URL('../../libs/shared/theme/libby/logo/', import.meta.url));

/** What a site with the logo publishes: every logo file, for the design page, and the icons. */
const SHIPPED = [
  'icons/apple-touch-icon.png',
  'icons/favicon.ico',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/site.webmanifest',
  'libby-naz-mark-color-dark.svg',
  'libby-naz-mark-color.svg',
  'libby-naz-mark-gray.svg',
  'libby-naz-mark-white.svg',
  'libby-naz-seal-color-dark.svg',
  'libby-naz-seal-color.svg',
  'libby-naz-seal-gray.svg',
  'libby-naz-seal-plain-color-dark.svg',
  'libby-naz-seal-plain-color.svg',
  'libby-naz-seal-plain-gray.svg',
  'libby-naz-seal-plain-white.svg',
  'libby-naz-seal-white.svg',
];

/** Every file under a folder: its path in it and its bytes. */
async function filesIn(folder: string): Promise<[string, Buffer][]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile());
  return Promise.all(
    files.map(async (entry): Promise<[string, Buffer]> => {
      const path = join(entry.parentPath, entry.name);
      return [relative(folder, path), await readFile(path)];
    }),
  );
}

/** Libby's logo and icon files; NOTICE.md is words about them, not artwork. */
async function artwork(): Promise<[string, Buffer][]> {
  return (await filesIn(LOGOS)).filter(([path]) => path !== 'NOTICE.md');
}

/**
 * The longest unbroken piece of each drawn path of an SVG. It stays as it is when the file is
 * renamed, recolored or written into a script or a stylesheet as a data: address.
 */
function pieces(svg: string): string[] {
  return [...svg.matchAll(/\sd="([^"]+)"/g)]
    .map(([, path = '']) => path.split(/\s+/).sort((a, b) => b.length - a.length)[0] ?? '')
    .filter((piece) => piece.length >= 16);
}

/** A built file's bytes, and those of every base64 data: address written into it. */
function carried(content: Buffer): Buffer[] {
  const address = /data:[\w/+.-]+(?:;[\w-]+=[\w-]+)*;base64,([A-Za-z0-9+/=]+)/g;
  const inline = [...content.toString('latin1').matchAll(address)].map(([, data = '']) =>
    Buffer.from(data, 'base64'),
  );
  return [content, ...inline];
}

/** Each logo drawing, with what to look for in a built file. */
function drawings(originals: [string, Buffer][]): { path: string; pieces: string[] }[] {
  return originals
    .filter(([path]) => path.endsWith('.svg'))
    .map(([path, content]) => ({ path, pieces: pieces(content.toString('utf8')) }));
}

/** The logo drawings a built file draws part of, however it carries them. */
function drawnIn(content: Buffer, drawn: ReturnType<typeof drawings>): string[] {
  const texts = carried(content).map((part) => part.toString('utf8'));
  return drawn
    .filter((file) => file.pieces.some((piece) => texts.some((text) => text.includes(piece))))
    .map((file) => file.path);
}

/** The logo files a built file is a copy of, or carries as a base64 data: address. */
function copiedIn(content: Buffer, originals: [string, Buffer][]): string[] {
  const parts = carried(content);
  return originals
    .filter(([, bytes]) => parts.some((part) => part.equals(bytes)))
    .map(([path]) => path);
}

test("a site built without the logo setting holds none of Libby's artwork", async () => {
  const originals = await artwork();
  const drawn = drawings(originals);
  // Every drawing must have something to look for, or the search proves nothing.
  expect(drawn.filter((file) => file.pieces.length === 0)).toEqual([]);

  const built = await filesIn(`${SITES_DIR}web`);
  expect(built.map(([path]) => path)).toContain('index.html');

  const found = built.flatMap(([path, content]) => [
    ...(/libby-naz/i.test(path) ? [`${path}: named after the logo`] : []),
    ...copiedIn(content, originals).map((original) => `${path}: holds ${original}`),
    ...drawnIn(content, drawn).map((original) => `${path}: draws part of ${original}`),
  ]);
  expect(found).toEqual([]);
});

test('a site built with it holds every logo file and the icons, each as a file of its own', async () => {
  const originals = await artwork();
  const built = await filesIn(`${SITES_DIR}web-logo`);
  const held = new Set(built.flatMap(([, content]) => copiedIn(content, originals)));
  expect([...held].sort()).toEqual(SHIPPED);

  // A build may write a small file into a script or a page instead of copying it; the site's
  // doesn't do that with a logo, so no file but the copies may draw any of one.
  const drawn = drawings(originals);
  const inline = built
    .filter(([, content]) => !originals.some(([, bytes]) => content.equals(bytes)))
    .filter(([, content]) => drawnIn(content, drawn).length > 0)
    .map(([path]) => path);
  expect(inline).toEqual([]);
});
