// logos.ts — which logo file is the picture on screen?
// Why: the light and dark logos must follow the scheme (phase-2.md §6.5 and §6.7), and a built
// app renames the files or puts a small one inline, so the test compares what the drawing is.
// How it connects: used by accessibility.spec.ts; the originals are in libs/shared/.
import { readFile } from 'node:fs/promises';
import { expect, type Locator } from '@playwright/test';

/** Expects the <img> to draw exactly what `file` (a path under libs/shared/) draws. */
export async function expectDraws(image: Locator, file: string): Promise<void> {
  const original = await readFile(new URL(`../../../libs/shared/${file}`, import.meta.url), 'utf8');
  await expect
    .poll(() =>
      image.evaluate(async (element, expected) => {
        // Every element and attribute, so quotes, spacing and comments don't matter.
        const drawing = (svg: string) =>
          [...new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('*')].map(
            (node) =>
              [
                node.localName,
                ...[...node.attributes].map((a) => `${a.name}=${a.value}`).sort(),
              ].join(' '),
          );
        const shown = await (await fetch((element as HTMLImageElement).currentSrc)).text();
        return JSON.stringify(drawing(shown)) === JSON.stringify(drawing(expected));
      }, original),
    )
    .toBe(true);
}
