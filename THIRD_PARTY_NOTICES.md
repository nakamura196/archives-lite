# Third-party notices

## ldas-design-system

`apps/admin/src/vendor/` and `apps/public/src/styles/vendor/` contain `static.css` and `tokens.css`
vendored from [nakamura196/ldas-design-system](https://github.com/nakamura196/ldas-design-system)
(commit 5aedb45, v0.7.0), MIT licensed, same author as this project. The files are used unchanged
apart from the removal of a web-font import.

## Sample data

`samples/naj/` is derived from the digital archive of the National Archives of Japan
(https://www.digital.archives.go.jp/). The catalogue data is provided under CC0; images are referenced
by IIIF manifest, not copied. See `samples/naj/about.md` for the credit text and terms of use.

## OpenSeadragon

Sites built from this project include [OpenSeadragon](https://openseadragon.github.io/) 6.1.1 (BSD-3-Clause) as
`viewer/openseadragon.js`. The licence text is at the top of that file.

## npm dependencies

Installed from the npm registry and locked in `package-lock.json`; each keeps its own licence.
