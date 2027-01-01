// Exports PDFs to samples/ so the files can be checked:
//   npm run samples && scripts/check-pdf.sh
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const out = new URL('../samples/', import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const server = await serve(0);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.exposeFunction('keep', (name, data) =>
  writeFileSync(new URL(name, out), Buffer.from(data, 'base64')),
);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const names = await page.evaluate(async () => {
  const load = (f) => import(`./assets/js/${f}.js`);
  const [data, { layCard }, { kitOf, loadFont }, { exportPdf }, { sheetPages, shopPages }] =
    await Promise.all(['data', 'card', 'canvas', 'export', 'print'].map(load));
  const { BACKS, BRAND, CARD, EXAMPLES, FONTS, LAYOUTS, PATTERNS, SCHEMES } = data;
  const picture = (w, h, draw) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    draw(canvas.getContext('2d'));
    return canvas;
  };
  const logo = picture(600, 400, (x) => {
    x.fillStyle = '#c2185b';
    x.arc(200, 200, 180, 0, 7);
    x.fill();
  });
  const photo = picture(900, 1200, (x) => {
    x.fillStyle = '#9db8c9';
    x.fillRect(0, 0, 900, 1200);
  });
  const made = [];
  const save = async (
    name,
    designs,
    plan,
    { font = 'public', art = { logo: null, photo: null }, lang = 'en' } = {},
  ) => {
    const fonts = await loadFont(font);
    const brand = { ...BRAND, name: 'Lakeview County Health' };
    const cards = designs.map((d) => ({ ...CARD, ...d })).map((d) => layCard(d, brand, art, kitOf(fonts)));
    const blob = await exportPdf(plan(cards), {
      title: `Business cards, ${name}`,
      author: brand.name,
      lang,
      fonts,
      art,
    });
    const url = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
    await window.keep(`${name}.pdf`, url.split(',')[1]);
    made.push(name);
  };
  const base = EXAMPLES[0][1];
  const words = {
    headline: 'We can help you get care',
    message: 'Free vaccines and testing. Walk in or call us.',
  };
  // every layout and back in one file, once wide and once tall, with a logo and a photo
  for (const tall of [false, true])
    await save(
      `layouts-${tall ? 'tall' : 'wide'}`,
      LAYOUTS.map((l, i) => ({
        ...base,
        ...words,
        tall,
        layout: l.id,
        mobile: '(555) 555-0167',
        back: BACKS[i % BACKS.length].id,
        pattern: PATTERNS[i % PATTERNS.length][0],
        backScheme: SCHEMES[i % 3][0],
      })),
      (cards) => shopPages(cards, { marks: tall }),
      { art: { logo, photo } },
    );
  for (const font of Object.keys(FONTS)) await save(`font-${font}`, [base], shopPages, { font });
  for (const [name, d] of EXAMPLES)
    await save(name.toLowerCase().replaceAll(' ', '-'), [d], (c) => sheetPages(c));
  await save(
    'team-a4',
    EXAMPLES.map(([, d]) => ({ ...d, size: 'eu' })),
    (c) => sheetPages(c, { paper: 'a4', copies: 3 }),
  );
  await save('tall-sheet', [{ ...base, tall: true }], (c) => sheetPages(c));
  // letters that the font doesn't have, right-to-left words, and a back in another language
  await save(
    'other-scripts',
    [
      {
        ...base,
        name: 'ليلى حداد',
        title: 'ممرضة الصحة العامة',
        lang: 'ar',
        back: 'message',
        backLang: 'zh',
        headline: '我们可以帮助您',
        message: '免费疫苗和检测',
      },
      {
        ...base,
        name: 'Nguyễn Thị Søren',
        back: 'message',
        backLang: 'vi',
        headline: 'Chúng tôi có thể giúp',
        message: 'Miễn phí',
      },
    ],
    shopPages,
    { lang: 'ar' },
  );
  await save('empty', [{ back: 'none' }], shopPages);
  return made;
});
await browser.close();
server.close();
console.log(`Made ${names.length} PDFs.`);
