# Business Card Designer

[![Checks](https://github.com/jdc724/business-card-designer/actions/workflows/checks.yml/badge.svg)](https://github.com/jdc724/business-card-designer/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2340b0)](LICENSE)

Design business cards for yourself or a whole team, and download accessible, print-ready PDFs.

**[Open the designer](https://jdc724.github.io/business-card-designer/)** or read the [guide](https://jdc724.github.io/business-card-designer/guide/).

![The designer. The front and back of a nurse's card are above eight fronts and five backs to choose from, with fields for her details beside them.](assets/img/screenshot-card.png)

## What it does

- **Looks right in any layout.** Eight fronts and five backs adjust to your words, in four sizes, wide or tall.
- **Prints properly.** Get a PDF with bleed for a print shop, or a sheet of cards for your own printer with the backs lined up.
- **Makes accessible PDFs.** Every file has real text, a reading order, a language, and descriptions for pictures and QR codes.
- **Checks before you print.** It finds words that are cut off or too small, blurry pictures, mistyped emails and QR codes that are too dense to scan.
- **Covers the whole team.** Paste a staff list to get a matching card, print PDF and contact file for each person.
- **Keeps your work private.** There are no accounts or analytics, and nothing leaves the browser.

| Your team | Your brand |
| --- | --- |
| ![Six matching cards made from a list of staff](assets/img/screenshot-team.png) | ![The brand page, with fields for a name, logo and colors beside sample cards](assets/img/screenshot-brand.png) |

Brand files from [OG Image Builder](https://jdc724.github.io/og-image-builder/) work here too.

## Run it

You need [Node.js](https://nodejs.org/) 20 or later.

```sh
npm install
npm start          # http://127.0.0.1:8080/
```

To put it online, copy the files to any web server, or turn on GitHub Pages for the `main` branch. GitHub Pages needs a public repository or a paid GitHub plan. Put your own address in [`site.json`](site.json), replace or remove the `connect` message there, and run `npm run build`.

To change the starting brand, color sets, sizes or examples, edit [`assets/js/data.js`](assets/js/data.js).

## Development

The site is plain HTML, CSS and JavaScript with no framework and no outside requests.

```sh
npm run build      # refresh the guide and shared page parts
npm run validate   # color contrast, contact files, QR codes, print plans and internal links
npm test           # features and accessibility, in a real browser
npm run samples    # make sample PDFs, then run scripts/check-pdf.sh to check them
npm run images     # remake the sharing image and screenshots
npm run links      # outside links in the guide
```

```text
index.html              The app
assets/js/data.js       Sizes, layouts, patterns, fonts, color sets and examples
assets/js/card.js       Lays out each side as a list of drawing steps
assets/js/canvas.js     Draws the steps on screen
assets/js/pdf.js        Writes the same steps as a tagged PDF
assets/js/print.js      Bleed, cut marks and sheets of cards
assets/js/contact.js    Contact files, QR codes and checks
assets/js/team.js       Spreadsheet reading and zip files
assets/js/app.js        Pages and controls
scripts/guide.mjs       The guide
```

`npm test` lays out every front and back at every size with short, long, accented, right-to-left and unspaced words. It fails if anything overlaps or leaves the safe area.

## Accessibility

**The site** targets WCAG 2.1 AA. Every page and layout is tested with [axe-core](https://github.com/dequelabs/axe-core) at desktop and phone widths, in light and dark themes. Automated tests can't find every barrier, so please [report any you meet](https://github.com/jdc724/business-card-designer/issues/new/choose).

**The PDFs** target PDF/UA-1. Eighteen samples are tested with [veraPDF](https://verapdf.org/) on every change, covering every layout, font and pattern. [PAC](https://pac.pdf-accessibility.org/en) runs only on Windows, so it isn't part of the automated tests. These samples haven't been opened in PAC yet.

**The cards** always use a text color with at least 4.5 to 1 contrast, whatever brand colors you choose. The app can't judge your logo or photo, so look at those yourself.

## Limits

- PDFs use RGB color. The print shop converts it to ink, so ask for a proof if an exact color matters.
- The fonts cover Latin letters, and some of them include Vietnamese. Lines in other alphabets are placed in the PDF as sharp pictures, with the words as their description.

## Privacy

Cards, photos and your brand are saved in the browser's storage. They aren't sent anywhere, don't follow you to another device, and are lost if browser data is cleared, so download a backup. Location data is removed from photos.

## License and credits

The code and guide are under the [MIT License](LICENSE). Cards you make are yours, with no credit needed.

QR codes are made with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT). The fonts are Public Sans, Atkinson Hyperlegible Next, Archivo, Nunito Sans, Source Serif 4 and Bitter, under the [SIL Open Font License](assets/fonts/OFL.txt). The photo of John Corbin isn't covered by the MIT License. This is a companion to the [Public Health Skill Tree](https://github.com/jdc724/public-health-skill-tree). It is an independent project, not affiliated with or endorsed by the companies it mentions.
