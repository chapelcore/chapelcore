// church-logo/none-variants.ts — the logo files the design page shows in a build without the
// logo setting: none.
// Why: phase-2.md §6.5: the logo panels appear only in Libby's build, and a build without the
// setting holds none of the artwork.
// How it connects: nuxt.config.ts points `#church-logo-variants` at this file or at the file
// named after the setting (libby-variants.ts). app/pages/design.vue imports it. It is apart from
// none.ts so that only the design page's code names every file: a page is told to fetch ahead
// each picture its code names.

/** One logo file, as the design page shows it. */
export interface LogoVariant {
  readonly form: 'Seal' | 'Plain seal' | 'Mark';
  readonly version: 'color' | 'gray' | 'color for dark' | 'white';
  /** The kind of background the file is drawn for. */
  readonly on: 'light' | 'dark';
  readonly src: string;
  /** The file's own proportions, so the page doesn't jump while it loads. */
  readonly width: number;
  readonly height: number;
}

export const churchLogoVariants: readonly LogoVariant[] = [];

/** What the design page says about the church's artwork, beside the files. */
export const churchLogoNote: string = '';
