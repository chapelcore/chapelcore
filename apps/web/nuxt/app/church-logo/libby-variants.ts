// church-logo/libby-variants.ts — every one of Libby's logo files, for the design page of a
// build with CHAPELCORE_SITE_LOGO=libby.
// Why: phase-2.md §6.5: the design page shows each file on the background it is drawn for. The
// artwork and the trademark inside the seals are Libby's alone
// (libs/shared/theme/libby/logo/NOTICE.md), so only Libby's build uses this file.
// How it connects: nuxt.config.ts points `#church-logo-variants` here for that setting; the
// build copies the files into _nuxt/ and gives their addresses. test/nuxt/design-page-logo.test.ts
// fails when a file in logo/ is missing here.
import markColorDark from '@chapelcore/theme/libby/logo/libby-naz-mark-color-dark.svg';
import markColor from '@chapelcore/theme/libby/logo/libby-naz-mark-color.svg';
import markGray from '@chapelcore/theme/libby/logo/libby-naz-mark-gray.svg';
import markWhite from '@chapelcore/theme/libby/logo/libby-naz-mark-white.svg';
import sealColorDark from '@chapelcore/theme/libby/logo/libby-naz-seal-color-dark.svg';
import sealColor from '@chapelcore/theme/libby/logo/libby-naz-seal-color.svg';
import sealGray from '@chapelcore/theme/libby/logo/libby-naz-seal-gray.svg';
import sealPlainColorDark from '@chapelcore/theme/libby/logo/libby-naz-seal-plain-color-dark.svg';
import sealPlainColor from '@chapelcore/theme/libby/logo/libby-naz-seal-plain-color.svg';
import sealPlainGray from '@chapelcore/theme/libby/logo/libby-naz-seal-plain-gray.svg';
import sealPlainWhite from '@chapelcore/theme/libby/logo/libby-naz-seal-plain-white.svg';
import sealWhite from '@chapelcore/theme/libby/logo/libby-naz-seal-white.svg';
import type { LogoVariant } from './none-variants';

/** What the design page says about the artwork, beside the files. */
export const churchLogoNote: string =
  "The seal holds the Church of the Nazarene's registered logo: don't recolor or alter the files.";

const seal = { form: 'Seal', width: 256, height: 263 } as const;
const plainSeal = { form: 'Plain seal', width: 256, height: 256 } as const;
const mark = { form: 'Mark', width: 256, height: 155 } as const;

export const churchLogoVariants: readonly LogoVariant[] = [
  { ...seal, version: 'color', on: 'light', src: sealColor },
  { ...seal, version: 'gray', on: 'light', src: sealGray },
  { ...seal, version: 'color for dark', on: 'dark', src: sealColorDark },
  { ...seal, version: 'white', on: 'dark', src: sealWhite },
  { ...plainSeal, version: 'color', on: 'light', src: sealPlainColor },
  { ...plainSeal, version: 'gray', on: 'light', src: sealPlainGray },
  { ...plainSeal, version: 'color for dark', on: 'dark', src: sealPlainColorDark },
  { ...plainSeal, version: 'white', on: 'dark', src: sealPlainWhite },
  { ...mark, version: 'color', on: 'light', src: markColor },
  { ...mark, version: 'gray', on: 'light', src: markGray },
  { ...mark, version: 'color for dark', on: 'dark', src: markColorDark },
  { ...mark, version: 'white', on: 'dark', src: markWhite },
];
