// @vitest-environment jsdom
// scheme-script.test.ts — the admin's head script.
// Why: phase-2.md §6.5: it must set the stored color scheme before the app starts, by the same
// rule as useColorScheme(): the same key, only `light` or `dark`, and no error where storage is
// blocked.
// How it connects: runs scheme-script.js, which nuxt.config.ts puts in <head>, against jsdom's
// document and storage. That the built page runs it is checked by e2e/tests/admin.spec.ts.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';

const script = () => readFileSync(resolve(import.meta.dirname, '../../scheme-script.js'), 'utf8');

function run(storage: Pick<Storage, 'getItem'> = window.localStorage): void {
  runInNewContext(script(), { document, localStorage: storage });
}

const theme = (): string | null => document.documentElement.getAttribute('data-theme');

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('the head script', () => {
  it.each(['light', 'dark'])('sets data-theme to a stored "%s"', (choice) => {
    window.localStorage.setItem('chapelcore-color-scheme', choice);
    run();
    expect(theme()).toBe(choice);
  });

  it.each(['system', 'Dark', 'blue', ''])('leaves the page to the system for "%s"', (value) => {
    window.localStorage.setItem('chapelcore-color-scheme', value);
    run();
    expect(theme()).toBeNull();
  });

  it('leaves the page to the system when nothing is stored', () => {
    run();
    expect(theme()).toBeNull();
  });

  it('raises no error where storage is blocked', () => {
    const blocked = {
      getItem: (): string => {
        throw new Error('SecurityError');
      },
    };
    expect(() => {
      run(blocked);
    }).not.toThrow();
    expect(theme()).toBeNull();
  });

  it('raises no error where even naming localStorage throws, as with blocked site data', () => {
    const page = {
      document,
      get localStorage(): never {
        throw new Error('SecurityError');
      },
    };
    expect(() => {
      runInNewContext(script(), page);
    }).not.toThrow();
    expect(theme()).toBeNull();
  });
});
