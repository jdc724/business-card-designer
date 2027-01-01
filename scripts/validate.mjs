// Checks the data, color sets, contact files, QR codes, lists, print plans, fonts and internal links. No browser needed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import jsQR from 'jsqr';
import { colorsOf } from '../assets/js/card.js';
import { contrast, readHex } from '../assets/js/color.js';
import { address, check, codeOf, dial, isEmail, slug, splitName, vcard } from '../assets/js/contact.js';
import * as data from '../assets/js/data.js';
import { readFont } from '../assets/js/font.js';
import { grid, sheetPages, shopPages } from '../assets/js/print.js';
import { readPeople, toCsv, zip } from '../assets/js/team.js';

const { BACKS, BRAND, CARD, EXAMPLES, FONTS, LAYOUTS, PALETTES, PATTERNS, SCHEMES, SIZES } = data;
const ROOT = fileURLToPath(new URL('..', import.meta.url));

// color sets, and 3,000 made-up brands: flat backgrounds must always get readable words
assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 1e-9);
assert.equal(readHex('ABC'), '#aabbcc');
for (const [name, bg, ink, accent] of PALETTES)
  assert.ok(contrast(bg, ink) >= 4.5 && contrast(bg, accent) >= 4.5, `${name}: words are hard to read`);
let seed = 7;
const color = () => `#${((seed = (seed * 48271) % 2147483647) % 0x1000000).toString(16).padStart(6, '0')}`;
for (let i = 0; i < 3000; i++) {
  const brand = { ...BRAND, bg: color(), ink: color(), accent: color() };
  for (const [scheme] of SCHEMES) {
    const c = colorsOf(brand, scheme);
    assert.ok(
      contrast(c.ink, c.bg) >= 4.5 && contrast(c.label, c.bg) >= 4.5,
      JSON.stringify({ brand, scheme }),
    );
  }
}

// examples use real choices, and only invented contact details
for (const [name, d] of EXAMPLES) {
  for (const k of Object.keys(d)) assert.ok(k in CARD, `${name}: unknown setting ${k}`);
  assert.ok(LAYOUTS.some((l) => l.id === d.layout) && BACKS.some((b) => b.id === d.back), name);
  assert.ok(
    PATTERNS.some(([p]) => p === d.pattern),
    name,
  );
  assert.match(d.email, /@example\.org$/);
  assert.match(d.phone || d.mobile, /555-01\d\d$/);
}

// fonts: every example must be covered, and letters must have widths
for (const [file, name] of Object.values(FONTS))
  for (const weight of ['Regular', 'Bold']) {
    const bytes = readFileSync(join(ROOT, `assets/fonts/${file}-${weight}.ttf`));
    const font = readFont(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), name);
    assert.ok(font.has('ÁÉÑñüß¿¡“”’–—…·@'), `${name}: missing letters`);
    for (const [, d] of EXAMPLES)
      for (const v of Object.values(d))
        if (typeof v === 'string') assert.ok(font.has(v.replace(/\n/g, '')), `${name}: ${v}`);
    assert.ok(
      font.place('AV').w < font.advance(font.cmap.get(65)) + font.advance(font.cmap.get(86)),
      `${name}: no kerning`,
    );
  }

// contact details
assert.ok(isEmail('a.b@example.org') && !isEmail('a@b') && !isEmail('a b@example.org'));
assert.equal(address('example.org'), 'https://example.org');
assert.equal(address('http://example.org/a?b=1'), 'http://example.org/a?b=1');
for (const bad of ['', 'nope', 'two words.org', 'javascript:alert(1)', 'mailto:a@example.org'])
  assert.equal(address(bad), null, bad);
assert.equal(dial('(555) 555-0142 ext. 12'), '5555550142,12');
assert.equal(dial('+44 20 7946 0018'), '+442079460018');
assert.deepEqual(splitName('Dr. Ana María Peña'), {
  first: 'Ana María',
  last: 'Peña',
  before: 'Dr.',
  after: '',
});
assert.deepEqual(splitName('Cher'), { first: 'Cher', last: '', before: '', after: '' });
assert.equal(slug('Søren Peña, MPH'), 's-ren-pena-mph');
const person = {
  ...CARD,
  ...EXAMPLES[0][1],
  name: 'José "Pepe" O’Neil; Jr',
  title: 'Nurse, lead',
  team: 'Ünïted services for families across the whole county and beyond it',
};
const brand = { ...BRAND, name: 'Health; Parks, & Co' };
const file = vcard(person, brand);
assert.ok(
  file.split('\r\n').every((l) => Buffer.byteLength(l) <= 75),
  'long lines are folded',
);
const unfolded = file.replace(/\r\n /g, '');
assert.match(unfolded, /\r\nORG:Health\\; Parks\\, & Co;Ünïted services/);
assert.match(unfolded, /\r\nTITLE:Nurse\\, lead\r\n/);
assert.match(unfolded, /\r\nADR;TYPE=WORK:;;210 Harbor Street\\, Suite 300\\nLakeview\\, MI 49999;;;;\r\n/);

// QR codes: read each one back
const read = (code) => {
  const k = 4;
  const size = (code.n + 8) * k;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, c] = [Math.floor(y / k) - 4, Math.floor(x / k) - 4];
      if (r >= 0 && c >= 0 && r < code.n && c < code.n && code.dark(r, c))
        pixels.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  return Buffer.from(jsQR(pixels, size, size).binaryData).toString('utf8');
};
for (const d of [
  person,
  { ...CARD, ...EXAMPLES[2][1] },
  { ...person, code: 'web' },
  { ...person, code: 'link', link: 'example.org/a' },
]) {
  const code = codeOf(d, brand);
  assert.equal(read(code), code.text);
  assert.match(code.alt, /^QR code that/);
}
assert.equal(codeOf({ ...CARD, code: 'web' }, brand), null);

// checks
const fine = { cut: [], small: 8.5, code: 0.5, photo: 0, logo: 0, foreign: '' };
const real = { ...CARD, name: 'Ana Li', phone: '555-555-0111', email: 'ana@agency.gov' };
const fixes = (d, r = {}, b = brand) =>
  check(d, b, { ...fine, ...r })
    .filter((c) => c.level === 'fix')
    .map((c) => c.field);
assert.deepEqual(fixes(real), []);
assert.deepEqual(fixes(real, {}, BRAND), ['brand']);
assert.deepEqual(fixes({ ...real, email: 'ana@', phone: '555' }), ['email', 'phone']);
assert.deepEqual(fixes(real, { cut: [['job title', 'title']] }), ['title']);
assert.deepEqual(fixes({ ...real, back: 'code' }, { code: 0.2 }), ['code']);

// lists
assert.deepEqual(readPeople('Name,Job Title,Shoe size\n"Li, Ana",Nurse,7\n\n'), {
  people: [{ name: 'Li, Ana', title: 'Nurse' }],
  ignored: ['Shoe size'],
});
assert.deepEqual(readPeople('First Name\tLast Name\tCell\nAna\tLi\t555').people, [
  { name: 'Ana Li', mobile: '555' },
]);
assert.ok(readPeople('a,b\nc,d').noName);
assert.match(toCsv([['=1+1']]), /"'=1\+1"/);

// zip: the directory must point at each file
const bytes = Buffer.concat(
  zip([
    ['a.txt', Buffer.from('hello')],
    ['b/é.txt', Buffer.from('there')],
  ]),
);
assert.equal(bytes.readUInt32LE(14), 0x3610a686, 'checksum of "hello"');
const directory = bytes.readUInt32LE(bytes.length - 6);
assert.equal(bytes.readUInt32LE(directory), 0x02014b50);

// print plans
const side = (size, tall) => {
  const { w, h, bleed } = SIZES[size];
  return tall ? { w: h, h: w, bleed } : { w, h, bleed };
};
const cardOf = (size, tall) => ({ front: side(size, tall), back: side(size, tall) });
const us = grid(side('us'), 'letter');
// Avery 5371: two columns and five rows, 3/4 inch from the sides and 1/2 inch from the top, with no gaps
assert.deepEqual([us.cols, us.rows, us.x, us.y], [2, 5, 54, 36]);
assert.deepEqual([grid(side('eu'), 'a4').each, grid(side('us', true), 'letter').each], [10, 10]);
const [front] = shopPages([cardOf('us')]);
assert.deepEqual([front.w, front.h, front.trim], [270, 162, [9, 9, 261, 153]]);
const onPage = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
for (const size of Object.keys(SIZES))
  for (const tall of [false, true])
    for (const paper of ['letter', 'a4']) {
      const cards = Array.from({ length: 3 }, () => cardOf(size, tall));
      const pages = sheetPages(cards, { paper, copies: 1 });
      assert.equal(pages.length, 2);
      const [fronts, backs] = pages.map((p) => p.places);
      const { w } = cards[0].front;
      fronts.forEach((place, i) => {
        const back = backs.find((b) => b.card === place.card);
        // turning the paper over swaps left and right, so x on the back counts from the other side
        for (const [x, y] of [
          [0, 0],
          [w, 0],
          [10, 20],
        ]) {
          const [fx, fy] = onPage(place.at, x, y);
          const [bx, by] = onPage(back.at, w - x, y);
          const at = `${size}, ${tall ? 'tall' : 'wide'}, ${paper}: back ${i} lines up`;
          assert.ok(Math.abs(pages[0].w - fx - bx) < 1e-6 && Math.abs(fy - by) < 1e-6, at);
          assert.ok(fx > 0 && fx < pages[0].w && fy > 0 && fy < pages[0].h, at);
        }
      });
    }
const full = sheetPages([cardOf('us')], {});
assert.deepEqual(
  [full.length, full[0].places.length, full[0].places.filter((p) => p.tagged).length],
  [2, 10, 1],
);

// pages
const files = ['index.html', 'guide/index.html'];
const text = new Map(files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]));
for (const [name, html] of text) {
  const description = html.match(/<meta name="description" content="(.*?)"/)[1];
  assert.ok(description.length <= 175, `${name}: description is too long`);
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g))
    JSON.parse(json);
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^https?:/.test(href)) continue;
    const [path, hash] = href.split('#');
    let target = path ? normalize(join(dirname(name), path)) : name;
    if (existsSync(join(ROOT, target)) && statSync(join(ROOT, target)).isDirectory())
      target = join(target, 'index.html');
    assert.ok(existsSync(join(ROOT, target)), `${name}: broken link ${href}`);
    if (hash)
      assert.match(text.get(target), new RegExp(`id="(v-)?${hash}"`), `${name}: no section for ${href}`);
  }
}
console.log('Colors, fonts, contact files, QR codes, lists, print plans and links are valid.');
