// Browser tests: main features, every layout and back with hard content, keyboard use, and axe accessibility rules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import jsQR from 'jsqr';
import { chromium } from 'playwright';
import { BACKS, LAYOUTS, SIZES } from '../assets/js/data.js';
import { serve } from './serve.mjs';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const problems = [];

async function open(options) {
  const page = await (await browser.newContext({ reducedMotion: 'reduce', ...options })).newPage();
  page.on('pageerror', (e) => problems.push(`Script error: ${e.message}`));
  page.on('request', (r) => {
    if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(url))
      problems.push(`Outside request: ${r.url()}`);
  });
  return page;
}
const load = async (page, path = '') => {
  await page.goto('about:blank');
  await page.goto(url + path);
  if (!/html|guide/.test(path)) await page.waitForSelector('html[data-ready]');
  await page.waitForTimeout(500);
};
async function audit(page, label) {
  if (!(await page.evaluate('!!window.axe'))) await page.evaluate(axe);
  const found = await page.evaluate(
    `axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 140)))`,
  );
  problems.push(...found.map((f) => `${label}: ${f}`));
  if (await page.evaluate('document.documentElement.scrollWidth > innerWidth'))
    problems.push(`${label}: scrolls sideways`);
}
const download = async (page, button) => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
  return { name: file.suggestedFilename(), data: readFileSync(await file.path()) };
};
try {
  const page = await open({ viewport: { width: 1300, height: 900 } });
  await load(page);

  /* the invitation */
  assert.ok(await page.isVisible('#connect'), 'the invitation shows on a first visit');
  for (const width of [1300, 360]) {
    await page.setViewportSize({ width, height: 900 });
    const [card, close] = [
      await page.locator('#connect').boundingBox(),
      await page.locator('#connect-close').boundingBox(),
    ];
    assert.ok(card.y > 0 && card.y + card.height <= 900, `the invitation floats in view at ${width}px`);
    assert.ok(
      close.x >= card.x &&
        close.y >= card.y &&
        close.x + close.width <= card.x + card.width &&
        close.y + close.height <= card.y + card.height,
      `the close button is inside the invitation at ${width}px`,
    );
  }
  await page.setViewportSize({ width: 1300, height: 900 });
  await page.focus('#connect-close');
  await page.keyboard.press('Enter');
  assert.ok(await page.isHidden('#connect'), 'the invitation closes from the keyboard');

  const shows = (selector, pattern) =>
    page.waitForFunction(
      ([s, p]) => new RegExp(p).test(document.querySelector(s).textContent),
      [selector, pattern.source],
    );
  const isPdf = (file, pages) => {
    const text = file.data.toString('latin1');
    assert.equal(text.slice(0, 8), '%PDF-1.7');
    assert.match(text, /\/MarkInfo <<\/Marked true>>/);
    assert.match(text, /<pdfuaid:part>1</);
    assert.equal(text.match(/\/Type \/Page /g).length, pages, `${file.name} has ${pages} pages`);
    return text;
  };

  /* details and checks */
  await shows('#check-n', /1 thing to fix/);
  await page.click('[data-jump=brand]');
  await page.waitForFunction(() => document.activeElement.id === 'h-brand');
  await page.fill('#b-name', 'Test Health');
  await page.click('header a[href="#card"]');
  await shows('#checks', /email is from an example/);
  await page.fill('#f-name', 'José Peña');
  await page.fill('#f-email', 'jose@');
  await shows('#checks', /Check the email address/);
  await page.click('[data-jump=email]');
  assert.equal(await page.evaluate('document.activeElement.id'), 'f-email', 'a check leads to its field');
  await page.fill('#f-email', 'jose@agency.gov');
  await shows('#check-n', /Ready to print/);
  assert.match(
    await page.getAttribute('#front', 'aria-label'),
    /^Front of your card\. José Peña, MSN, RN\. /,
  );
  await page.fill('#f-name', 'José Peña Wojciechowska-Montgomery the Third of Lakeview Coun');
  await page.fill(
    '#f-title',
    'Coordinator of everything that anybody has ever asked about, and then some more'.slice(0, 90),
  );
  await page.fill('#f-mobile', '(555) 555-0199');
  await page.evaluate(() => document.querySelector('input[name=layout][value=code]').click());
  await shows('#checks', /shrank to|doesn’t fit/);
  await page.fill('#f-name', 'José Peña');
  await page.fill('#f-title', 'Nurse');
  await page.fill('#f-mobile', '');

  /* downloads */
  const shop = await download(page, '#get-shop');
  assert.equal(shop.name, 'jose-pena-business-card.pdf');
  const text = isPdf(shop, 2);
  assert.match(text, /\/MediaBox \[0 0 270 162\] \/BleedBox \[0 0 270 162\] \/TrimBox \[9 9 261 153\]/);
  await page.check('#g-marks');
  assert.match(isPdf(await download(page, '#get-shop'), 2), /\/TrimBox \[33 33 285 177\]/);
  await page.selectOption('#g-paper', 'letter');
  assert.match(await page.innerText('#sheet-about'), /10 cards on a sheet.*perforated/);
  isPdf(await download(page, '#get-sheet'), 2);
  const png = await download(page, '#get-front');
  assert.deepEqual([png.data.readUInt32BE(16), png.data.readUInt32BE(20)], [2100, 1200]);
  const vcf = await download(page, '#get-vcf');
  assert.match(vcf.data.toString(), /\r\nFN:José Peña\\, MSN\\, RN\r\nORG:Test Health/);
  /* the QR code, read from the finished image */
  const pixels = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 1050, height: 600 });
    c.getContext('2d').drawImage(img, 0, 0, 1050, 600);
    return [...c.getContext('2d').getImageData(0, 0, 1050, 600).data];
  }, png.data.toString('base64'));
  const scanned = jsQR(Uint8ClampedArray.from(pixels), 1050, 600);
  assert.match(
    Buffer.from(scanned.binaryData).toString(),
    /^BEGIN:VCARD[^]*EMAIL:jose@agency\.gov[^]*END:VCARD$/,
  );
  await page.selectOption('#f-code', 'link');
  await shows('#checks', /Add a web address/);
  await page.fill('#f-link', 'example.org/book');
  await shows('#check-n', /Ready/);
  assert.match(await page.getAttribute('#front', 'aria-label'), /QR code that opens example\.org\/book/);

  /* photo */
  const photo = Buffer.from(
    await page.evaluate(() => {
      const c = Object.assign(document.createElement('canvas'), { width: 900, height: 600 });
      c.getContext('2d').fillRect(0, 0, 900, 600);
      return c.toDataURL('image/png').split(',')[1];
    }),
    'base64',
  );
  await page.evaluate(() => document.querySelector('input[name=layout][value=photo]').click());
  await shows('#checks', /Add a photo/);
  await page.setInputFiles('#f-photo', { name: 'a.png', mimeType: 'image/png', buffer: photo });
  await page.waitForSelector('#photo-moves:not([hidden])');
  await shows('#check-n', /Ready/);
  assert.match(isPdf(await download(page, '#get-shop'), 2), /DCTDecode/);
  await page.setInputFiles('#f-photo', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('no') });
  await shows('#photo-err', /could not be opened/);

  /* backs, sizes and guides */
  await page.evaluate(() => document.querySelector('input[name=back][value=none]').click());
  await page.waitForSelector('#back-box[hidden]', { state: 'attached' });
  isPdf(await download(page, '#get-shop'), 1);
  await page.evaluate(() => document.querySelector('input[name=back][value=visit]').click());
  await shows('#checks', /Most pens/);
  await page.selectOption('#f-size', 'eu');
  await page.check('#f-tall');
  await shows('#shop-about', /55 × 85 mm with 3 mm of bleed/);
  await page.selectOption('#f-size', 'square');
  assert.ok(!(await page.isVisible('#w-tall')), 'a square card has no tall version');
  const before = await page.evaluate('document.querySelector("#front").width');
  await page.check('#guides');
  await page.waitForFunction((w) => document.querySelector('#front').width > w, before);
  await page.uncheck('#guides');
  await page.selectOption('#f-size', 'us');
  await page.evaluate(() => document.querySelector('input[name=layout][value=band]').click());

  /* letters that the font lacks */
  await page.fill('#f-name', 'ليلى حداد');
  await shows('#checks', /This font doesn’t have/);
  assert.match(isPdf(await download(page, '#get-shop'), 2), /\/S \/Figure[^>]*\/Alt <FEFF0644/);
  await page.fill('#f-name', 'José Peña');

  /* brand, with a logo that has no size */
  await page.click('header a[href="#brand"]');
  await page.setInputFiles('#b-logo', {
    name: 'l.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100"><rect width="400" height="100" fill="#e00"/></svg>',
    ),
  });
  await page.waitForSelector('#logo-options:not([hidden])');
  await page.fill('#c-bg', 'nope');
  await page.keyboard.press('Tab');
  assert.match(await page.innerText('#color-err'), /color code/);
  await page.fill('#c-bg', '#fc0');
  await page.keyboard.press('Tab');
  assert.equal(await page.inputValue('#c-bg'), '#ffcc00');
  await shows('#color-note', /near-black/);
  await page.check('input[name=font][value=bitter]');
  const file = await download(page, '#brand-save');
  assert.equal(file.name, 'test-health-brand.json');
  await page.click('[data-set="1"]');
  await page.click('#logo-off');
  // a brand file from OG Image Builder works too
  const shared = Buffer.from(
    file.data.toString().replace('business-card-designer-brand', 'og-image-builder-brand'),
  );
  await page.setInputFiles('#brand-open', { name: file.name, mimeType: 'application/json', buffer: shared });
  await page.waitForFunction(() => document.querySelector('#c-bg').value === '#ffcc00');
  assert.ok(await page.isVisible('#logo-options'), 'the brand file brings back the logo');
  assert.ok(await page.isChecked('input[name=font][value=bitter]'));
  await page.setInputFiles('#brand-open', {
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await shows('#brand-err', /isn’t a brand file/);

  /* team */
  await page.click('header a[href="#team"]');
  await page.click('#t-read');
  assert.match(await page.innerText('#t-err'), /at least one person/);
  await page.fill('#t-text', 'a,b\nc,d');
  await page.click('#t-read');
  assert.match(await page.innerText('#t-err'), /must be “name”/);
  await page.fill(
    '#t-text',
    'name,email,shoe\nAna Li,ana@agency.gov,7\nAna Li,ana2@agency.gov,8\n"Bo ""B"" Cy",bo@,9',
  );
  await page.click('#t-read');
  await page.waitForFunction(() => document.activeElement.id === 'h-out');
  assert.equal(await page.locator('#t-list li').count(), 3);
  assert.match(await page.innerText('#t-n'), /3 cards\. 1 has something to fix.*Columns not used: shoe/);
  const all = await download(page, '#t-zip');
  const names = all.data.toString('latin1');
  for (const n of ['ana-li.pdf', 'ana-li-2.pdf', 'ana-li-2.vcf', 'bo-b-cy.pdf'])
    assert.ok(names.includes(n), `the zip holds ${n}`);
  await page.selectOption('#t-copies', '5');
  isPdf(await download(page, '#t-sheet'), 4);
  const sample = await download(page, '#t-sample');
  await page.setInputFiles('#t-file', { name: 's.csv', mimeType: 'text/csv', buffer: sample.data });
  await page.waitForFunction(() => document.querySelectorAll('#t-list li').length === 2);

  /* saved cards, backup and delete */
  await page.click('header a[href="#saved"]');
  await page.waitForSelector('#saved li');
  const count = await page.locator('#saved li').count();
  await page.click('[data-example="3"]');
  await page.waitForFunction(() => document.activeElement.id === 'h-card');
  assert.equal(await page.inputValue('#f-name'), 'Lakeview Clinic');
  await page.click('header a[href="#saved"]');
  await page.waitForFunction((n) => document.querySelectorAll('#saved li').length === n + 1, count);
  const backup = await download(page, '#backup');
  await page.click('#saved [data-do=delete]');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#saved li').count(), count + 1, 'Escape keeps the card');
  await page.click('#saved [data-do=delete]');
  await page.click('#ask-yes');
  await page.waitForFunction((n) => document.querySelectorAll('#saved li').length === n, count);
  await page.click('#wipe');
  await page.click('#ask-yes');
  await page.waitForFunction(() => document.activeElement.id === 'h-saved');
  await page.setInputFiles('#restore', { name: 'b.json', mimeType: 'application/json', buffer: backup.data });
  await page.click('#ask-yes');
  await page.waitForFunction((n) => document.querySelectorAll('#saved li').length >= n + 1, count);
  await page.click('header a[href="#brand"]');
  assert.equal(await page.inputValue('#b-name'), 'Test Health', 'the backup brings back the brand');
  // a reload right after typing must not lose the change
  await page.fill('#b-name', 'Test Health 2');
  await page.waitForTimeout(100);
  await page.reload();
  await page.waitForSelector('html[data-ready]');
  assert.equal(await page.inputValue('#b-name'), 'Test Health 2', 'work is kept after a reload');

  /* every layout and back at every size, with short, long, accented, right-to-left and unspaced words */
  const bad = await page.evaluate(
    async ([layouts, backs, sizes]) => {
      const { lay } = await import('./assets/js/card.js');
      const { kitOf, loadFont } = await import('./assets/js/canvas.js');
      const { BRAND, CARD, PEOPLE, DETAILS } = await import('./assets/js/data.js');
      const long = 'Comprehensive community health improvement planning for every neighborhood '.repeat(3);
      const most = Object.fromEntries(DETAILS.map(([id, , max]) => [id, max]));
      const logos = [
        null,
        { width: 400, height: 400 },
        { width: 900, height: 120 },
        { width: 120, height: 600 },
      ];
      const out = [];
      for (const font of ['public', 'bitter']) {
        const kit = kitOf(await loadFont(font));
        for (const size of sizes)
          for (const tall of size === 'square' ? [false] : [false, true])
            for (const words of [
              'Flu',
              'Food safety for home bakers',
              long,
              'Ünïted hëalth för äll',
              'صحة المجتمع للجميع',
              '社区健康对每个人都很重要',
              'W'.repeat(160),
              '',
            ])
              for (const [n, logo] of logos.entries()) {
                const d = {
                  ...CARD,
                  size,
                  tall,
                  large: n % 2 === 1,
                  headline: words.slice(0, 80),
                  message: words,
                  pattern: 'dots',
                };
                for (const k of PEOPLE) d[k] = words.slice(0, most[k]);
                const assets = { logo, photo: n ? { width: 900, height: 600 } : null };
                const brand = { ...BRAND, name: words.slice(0, 80), tile: n === 2 };
                for (const [side, list] of [
                  ['front', layouts],
                  ['back', backs],
                ])
                  for (const id of list) {
                    const s = lay(
                      { ...d, layout: side === 'front' ? id : 'columns', back: id },
                      brand,
                      side,
                      assets,
                      kit,
                    );
                    const at = `${id} ${side}, ${size}${tall ? ' tall' : ''}, ${words.slice(0, 10)}, logo ${n}, ${font}`;
                    const boxes = s.ops.flatMap((o) =>
                      o.type === 'text'
                        ? o.lines.map((l) => ({
                            name: o.name,
                            x: l.x,
                            y: l.y - o.size * 0.72,
                            w: l.w,
                            h: o.size * 0.72,
                          }))
                        : o.type === 'code' || o.key === 'logo'
                          ? [{ name: o.key ?? 'code', ...o }]
                          : o.clip
                            ? [{ name: 'photo', ...o.clip, edge: true }]
                            : [],
                    );
                    for (const b of boxes)
                      if (
                        !b.edge &&
                        (b.x < 8.9 || b.y < 8.9 || b.x + b.w > s.w - 8.9 || b.y + b.h > s.h - 8.9)
                      )
                        out.push(`${at}: ${b.name} leaves the safe area`);
                    for (const [i, a] of boxes.entries())
                      for (const b of boxes.slice(i + 1))
                        if (
                          a.x < b.x + b.w - 0.5 &&
                          b.x < a.x + a.w - 0.5 &&
                          a.y < b.y + b.h - 0.5 &&
                          b.y < a.y + a.h - 0.5
                        )
                          out.push(`${at}: ${a.name} covers ${b.name}`);
                  }
              }
      }
      return out;
    },
    [LAYOUTS.map((l) => l.id), BACKS.map((b) => b.id), Object.keys(SIZES)],
  );
  if (bad.length) problems.push(`${bad.length} layout problems`, ...bad.slice(0, 25));

  /* accessibility */
  const paths = ['', '#brand', '#team', '#saved', 'guide/', '404.html'];
  for (const [width, colorScheme] of [
    [1300, 'light'],
    [360, 'dark'],
    [320, 'light'],
  ]) {
    const view = await open({ viewport: { width, height: 800 }, colorScheme });
    for (const path of paths) {
      if (path === '404.html') await view.route(/jdc724\.github\.io/, (r) => r.abort());
      await load(view, path);
      if (path === '#team') {
        await view.fill('#t-text', 'name\nOne\nTwo');
        await view.click('#t-read');
        await view.waitForSelector('#t-list li');
      }
      await audit(view, `${path || 'card'} at ${width}px`);
    }
    await load(view);
    for (const [group, list] of [
      ['layout', LAYOUTS],
      ['back', BACKS],
    ])
      for (const { id } of list) {
        await view.evaluate(
          ([g, v]) => document.querySelector(`input[name=${g}][value=${v}]`).click(),
          [group, id],
        );
        await view.waitForTimeout(300);
        await audit(view, `${id} ${group} at ${width}px`);
      }
    await view.goto(`${url}#saved`);
    await view.click('#saved [data-do=delete]');
    await audit(view, `delete dialog at ${width}px`);
  }
  assert.deepEqual(
    problems.filter((p) => !p.includes('Outside request: https://jdc724.github.io/')),
    [],
  );
  console.log(
    'Features work, every layout holds up with hard content, and no view has automated accessibility violations.',
  );
} finally {
  await browser.close();
  server.close();
}
