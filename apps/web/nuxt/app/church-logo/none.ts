// church-logo/none.ts — the church logo of a build without the logo setting: none.
// Why: phase-2.md §6.5: without CHAPELCORE_SITE_LOGO a build must hold no logo at all, so the
// choice is made when the site is built, not while it runs: an import of the artwork anywhere in
// the app would put it into every church's build.
// How it connects: nuxt.config.ts points `#church-logo` at this file or at the file named after
// the setting (libby.ts). app/pages/index.vue imports it. The design page's list of every file
// is apart (none-variants.ts), so the coming-soon page asks for no file it doesn't show.

/** A church's logo: the file for light backgrounds and the one for dark ones. */
export interface ChurchLogo {
  readonly light: string;
  readonly dark: string;
}

export const churchLogo: ChurchLogo | null = null;
