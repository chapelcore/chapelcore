// church-logo/libby.ts — Libby's logo, for a build with CHAPELCORE_SITE_LOGO=libby.
// Why: phase-2.md §6.5 and §6.6: the full seal holds the Church of the Nazarene's registered
// logo (libs/shared/theme/libby/logo/NOTICE.md), so only this file imports it, and only Libby's
// build uses this file.
// How it connects: nuxt.config.ts points `#church-logo` here for that setting; the build copies
// the two files into _nuxt/ and gives their addresses.
import dark from '@chapelcore/theme/libby/logo/libby-naz-seal-color-dark.svg';
import light from '@chapelcore/theme/libby/logo/libby-naz-seal-color.svg';
import type { ChurchLogo } from './none';

export const churchLogo: ChurchLogo | null = { light, dark };
