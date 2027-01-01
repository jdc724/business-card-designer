// Remakes the pictures of this app: its sharing image, the touch icon and the README screenshots.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const IMG = fileURLToPath(new URL('../assets/img/', import.meta.url));
const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
await context.addInitScript(() => localStorage.setItem('business-card-designer-connect-closed', '1'));
const page = await context.newPage();
await page.goto(url);
await page.waitForSelector('html[data-ready]');

// the sharing image: real cards, laid out on a table
const social = await page.evaluate(async () => {
  const { layCard } = await import('./assets/js/card.js');
  const { canvasFor, kitOf, loadFont } = await import('./assets/js/canvas.js');
  const { BRAND, CARD, EXAMPLES } = await import('./assets/js/data.js');
  const fonts = await loadFont('public');
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2340b0';
  ctx.fillRect(0, 0, 1200, 630);
  const brand = { ...BRAND, name: 'Lakeview County Health' };
  const images = { logo: null, photo: null };
  const show = (example, side, x, y, w, more = {}) => {
    const made = layCard({ ...CARD, ...EXAMPLES[example][1], ...more }, brand, images, kitOf(fonts));
    const card = canvasFor(made[side], w * 2, { fonts, images });
    ctx.save();
    ctx.shadowColor = '#0007';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(card, x, y, w, (w * card.height) / card.width);
    ctx.restore();
  };
  show(4, 'back', 626, 62, 510, { backScheme: 'accent' });
  show(2, 'front', 560, 292, 510);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 84px "Card PublicSans"';
  ctx.letterSpacing = '-2px';
  ['Business', 'Card', 'Designer'].forEach((t, i) => ctx.fillText(t, 64, 160 + i * 88));
  ctx.font = '400 34px "Card PublicSans"';
  ctx.letterSpacing = '0px';
  ['Accessible, print-ready', 'cards for you or your', 'whole team'].forEach((t, i) =>
    ctx.fillText(t, 64, 424 + i * 46),
  );
  return canvas.toDataURL('image/png').split(',')[1];
});
writeFileSync(`${IMG}social-card.png`, Buffer.from(social, 'base64'));

await page.click('header a[href="#brand"]');
await page.fill('#b-name', 'Lakeview County Health');
await page.click('header a[href="#card"]');
await page.evaluate(() => document.querySelector('input[name=layout][value=panel]').click());
await page.evaluate(() => document.querySelector('input[name=pattern][value=rings]').click());
await page.waitForTimeout(700);
await page.screenshot({ path: `${IMG}screenshot-card.png` });
await page.click('header a[href="#team"]');
await page.fill(
  '#t-text',
  'name,credentials,job title,phone,email\nAna Li,RN,Immunization nurse,(555) 555-0111,ana.li@example.org\nBo Chen,MPH,Epidemiologist,(555) 555-0112,bo.chen@example.org\nCam Ortiz,REHS,Food safety inspector,(555) 555-0113,cam.ortiz@example.org\nDee Walker,CHW,Community health worker,(555) 555-0114,dee.walker@example.org\nEli Haddad,,Communications lead,(555) 555-0115,eli.haddad@example.org\nFay Novak,CPA,Finance manager,(555) 555-0116,fay.novak@example.org',
);
await page.click('#t-read');
await page.waitForSelector('#t-list li');
await page.waitForTimeout(500);
await page.evaluate(() =>
  scrollTo(0, document.getElementById('t-list').getBoundingClientRect().top + scrollY - 60),
);
await page.screenshot({
  path: `${IMG}screenshot-team.png`,
  clip: { x: 130, y: 0, width: 1180, height: 760 },
});
await page.click('header a[href="#brand"]');
await page.click('[data-set="2"]');
await page.waitForTimeout(600);
await page.screenshot({
  path: `${IMG}screenshot-brand.png`,
  clip: { x: 130, y: 60, width: 1180, height: 760 },
});

const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
await icon.setContent(
  `<style>body{margin:0;background:#2340b0}svg{display:block;width:180px}</style>${readFileSync(`${IMG}favicon.svg`, 'utf8')}`,
);
await icon.screenshot({ path: `${IMG}apple-touch-icon.png` });
await browser.close();
server.close();
console.log('Images updated.');
