<!--
  SOURCES.md — where each font file in this folder comes from, and its SHA-256.
  Why: the fonts are third-party files served unmodified; this list is how anyone can confirm that.
  How it connects: scripts/check-fonts.mjs reads the tables and fails when a file differs, is
  missing or is not listed (docs/plans/phase-2.md §6.4). The theme's fonts.css loads the files,
  except Atkinson's, which the admin's VersionBadge.vue loads.
-->

# Font sources

Every file is the upstream file, byte for byte: no subsetting, renaming or converting. All four
fonts are licensed under the SIL Open Font License 1.1; each folder's `OFL.txt` is the license.

To update a font: download the new files at a pinned commit or release, replace them here, and
change their rows (`sha256sum <file>`), in a reviewed PR. Every file added to this folder needs
a row. A font in use changes the screenshots, so make new ones
([development.md §9.6](../../../docs/runbooks/development.md#96-changing-the-look-on-purpose)).

## Cinzel 2.000

[`NDISCOVER/Cinzel`](https://github.com/NDISCOVER/Cinzel) at commit `dd598495b0fb2ad84270d5cc75d642d2f1e8eabf`. Reserved Font Name "Cinzel Decorative", a separate font that is not used here.

| File | SHA-256 | URL |
|---|---|---|
| `cinzel/Cinzel[wght].ttf` | `f4d83d34d1f6c741193e4acf4b3dff9531e5a67b6aa65228d00a7db72a4e0f34` | https://raw.githubusercontent.com/NDISCOVER/Cinzel/dd598495b0fb2ad84270d5cc75d642d2f1e8eabf/fonts/variable/Cinzel%5Bwght%5D.ttf |
| `cinzel/OFL.txt` | `a46624198eeb4c2e442c38b0ff3bd8f52caeefd76675c36f410e2fb69014a239` | https://raw.githubusercontent.com/NDISCOVER/Cinzel/dd598495b0fb2ad84270d5cc75d642d2f1e8eabf/OFL.txt |

## Lora 3.021

[`cyrealtype/Lora-Cyrillic`](https://github.com/cyrealtype/Lora-Cyrillic) at commit `0caf2e6389163dd49e5f973d7ed8bf42e60d83a2`. Reserved Font Name "Lora".

| File | SHA-256 | URL |
|---|---|---|
| `lora/Lora[wght].woff2` | `e4359fb64060d178a1a2d14e56e6dcba97a79361328e0492b67891e7a454e1e3` | https://raw.githubusercontent.com/cyrealtype/Lora-Cyrillic/0caf2e6389163dd49e5f973d7ed8bf42e60d83a2/fonts/webfonts/Lora%5Bwght%5D.woff2 |
| `lora/Lora-Italic[wght].woff2` | `5b9c73c0ee6be6d1bc32f866cd69f71b9d37604d9b0277938b2cdb26f1f87190` | https://raw.githubusercontent.com/cyrealtype/Lora-Cyrillic/0caf2e6389163dd49e5f973d7ed8bf42e60d83a2/fonts/webfonts/Lora-Italic%5Bwght%5D.woff2 |
| `lora/OFL.txt` | `1d9a970809ac804b582a6ce7f0ebc4e7fefcbfd7ff6299cad35ee656a21be716` | https://raw.githubusercontent.com/cyrealtype/Lora-Cyrillic/0caf2e6389163dd49e5f973d7ed8bf42e60d83a2/OFL.txt |

## DM Sans 4.004

[`googlefonts/dm-fonts`](https://github.com/googlefonts/dm-fonts) at commit `4412393b7d2de9fe7a92064c2dce9b5af5d7fd26`. No Reserved Font Name. The repository is archived. `OFL.txt` has CRLF line endings, as published.

| File | SHA-256 | URL |
|---|---|---|
| `dm-sans/DMSans[opsz,wght].woff2` | `0add1329f56a835a5df780b431ece97fff8b2a2deaa930aee93f1d4b9f3b2f5e` | https://raw.githubusercontent.com/googlefonts/dm-fonts/4412393b7d2de9fe7a92064c2dce9b5af5d7fd26/Sans/fonts/webfonts/DMSans%5Bopsz%2Cwght%5D.woff2 |
| `dm-sans/DMSans-Italic[opsz,wght].woff2` | `e805753a818dbfdc22c4a0a81da0fbdf1fb88fd97a7bdf6db9f74dfc73877b4a` | https://raw.githubusercontent.com/googlefonts/dm-fonts/4412393b7d2de9fe7a92064c2dce9b5af5d7fd26/Sans/fonts/webfonts/DMSans-Italic%5Bopsz%2Cwght%5D.woff2 |
| `dm-sans/OFL.txt` | `9af36190332437f5ecd09974de43c1f7c77a310a996cdd8ceb25628b458840e1` | https://raw.githubusercontent.com/googlefonts/dm-fonts/4412393b7d2de9fe7a92064c2dce9b5af5d7fd26/Sans/OFL.txt |

## Atkinson Hyperlegible Next 2.001

[`googlefonts/atkinson-hyperlegible-next`](https://github.com/googlefonts/atkinson-hyperlegible-next) at commit `7925f50f649b3813257faf2f4c0b381011f434f1`. No Reserved Font Name in this `OFL.txt`; "Atkinson" and "Hyperlegible" are treated as reserved. The repository is archived.

| File | SHA-256 | URL |
|---|---|---|
| `atkinson-hyperlegible-next/AtkinsonHyperlegibleNext[wght].woff2` | `abde1ad5cf78b9ac575ef90d991f2e9101eb0b3b6668bde9a00e2e1e27d99afd` | https://raw.githubusercontent.com/googlefonts/atkinson-hyperlegible-next/7925f50f649b3813257faf2f4c0b381011f434f1/fonts/webfonts/AtkinsonHyperlegibleNext%5Bwght%5D.woff2 |
| `atkinson-hyperlegible-next/OFL.txt` | `aca6a428580965d2297d1b718042dd427c2a9443ece3b0d02d758e161e0c4030` | https://raw.githubusercontent.com/googlefonts/atkinson-hyperlegible-next/7925f50f649b3813257faf2f4c0b381011f434f1/OFL.txt |
