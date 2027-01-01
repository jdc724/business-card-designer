# Contributing

Corrections and ideas are welcome. You don't need to write code: [open an issue](https://github.com/jdc724/business-card-designer/issues/new/choose) and describe the change. Leave out real names and contact details.

## Build and test

You need [Node.js](https://nodejs.org/) 20 or later. The PDF check also needs Java.

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run build                     # after editing site.json, scripts/guide.mjs or scripts/build.mjs
npm run validate
npm test
npm run samples && scripts/check-pdf.sh
```

Don't edit `guide/index.html`, `sitemap.xml`, `404.html` or the marked blocks in `index.html`. The build overwrites them.

## Add a layout

1. Add it to `LAYOUTS` in [`assets/js/data.js`](assets/js/data.js).
2. Place its words in `FRONT` in [`assets/js/card.js`](assets/js/card.js). Use `solve`, so that words shrink before they are cut, and handle both wide and tall cards.
3. Run `npm test`, which tries the new layout with hard content at every size.

Draw decoration with `rect`, `path` or `clip`, which screen readers skip. Give every picture an `alt`. The preview and the PDF both come from the same list of steps, so there is nothing else to change.

Keep layout ids the same once they are in use, because saved cards depend on them.

## Accessibility

Changes must meet WCAG 2.1 AA, and PDFs must meet PDF/UA-1. The tests catch common failures, but please also try your change with only a keyboard, at 200% zoom, and with a screen reader if you can. For PDF changes, open a sample in [PAC](https://pac.pdf-accessibility.org/en) on Windows.

By contributing, you agree that your work is shared under the [MIT License](LICENSE).
