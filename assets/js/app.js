// The pages: card, brand, team and saved cards.
import { canvasFor, kitOf, loadFont, paint, pictureOf } from './canvas.js';
import { colorsOf, layCard } from './card.js';
import { contrast, readHex } from './color.js';
import { check, clean, esc, slug, usesCode, vcard } from './contact.js';
import {
  BACKS,
  BRAND,
  CARD,
  COLUMNS,
  DETAILS,
  EXAMPLES,
  FONTS,
  LANGUAGES,
  LAYOUTS,
  PALETTES,
  PAPERS,
  PATTERNS,
  PEOPLE,
  SCHEMES,
  SIZES,
} from './data.js';
import { exportPdf } from './export.js';
import { grid, sheetPages, shopPages } from './print.js';
import * as store from './store.js';
import { readPeople, toCsv, zip } from './team.js';

const $ = (id) => document.getElementById(id);
const say = (text) => {
  $('say').textContent = '';
  setTimeout(() => ($('say').textContent = text), 50);
};
const later = (work, ms) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(work, ms, ...args);
  };
};
/** Saves right away, so that closing the page doesn't lose the last change. Saves never overlap. */
const saver = (work) => {
  let busy = false;
  let again = false;
  return async () => {
    if (busy) return void (again = true);
    busy = true;
    try {
      do {
        again = false;
        await work();
      } while (again);
    } finally {
      busy = false;
    }
  };
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

let brand = { ...BRAND };
let card = { ...CARD };
const art = { logo: null, photo: null };
let fonts;

/* ---------- pictures and files ---------- */
const picture = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file could not be opened as a picture. Try a PNG or JPEG.'));
    img.src = src;
  });
const asDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('This file could not be read.'));
    reader.readAsDataURL(blob);
  });
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Shrinks big pictures so they save quickly. Redrawing also drops location data from photos. */
async function readPicture(file, { most, type }) {
  if (file.type === 'image/svg+xml') {
    // some browsers can't draw an SVG without a width and height
    const svg = new DOMParser().parseFromString(await file.text(), 'image/svg+xml').documentElement;
    const box = svg
      .getAttribute('viewBox')
      ?.split(/[\s,]+/)
      .map(Number);
    if (
      box?.length === 4 &&
      !(parseFloat(svg.getAttribute('width')) > 0 && !/%/.test(svg.getAttribute('width')))
    ) {
      svg.setAttribute('width', box[2]);
      svg.setAttribute('height', box[3]);
    }
    file = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
  }
  const img = await picture(await asDataUrl(file));
  const svg = file.type === 'image/svg+xml';
  const [w, h] = [img.naturalWidth || 300, img.naturalHeight || 150];
  const scale = svg ? Math.min(4, most / Math.max(w, h)) : Math.min(1, most / Math.max(w, h));
  const canvas = canvasOf(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, 0.88);
}

function save(name, blob) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const toBlob = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('This browser could not make the file.'))),
      'image/png',
    ),
  );
/** Lays out a card and keeps the pictures that belong with it. */
const layout = (d, { b = brand, assets = art, f = fonts } = {}) => ({
  ...layCard(d, b, assets, kitOf(f)),
  images: assets,
});
const draw = (made, side, width, options = {}) =>
  canvasFor(made[side], width, { fonts, images: made.images, ...options });
const hidden = (canvas) => (canvas.setAttribute('aria-hidden', 'true'), canvas);

/* ---------- PDF ---------- */
const pdf = (pages, title, d = card) =>
  exportPdf(pages, {
    title,
    author: clean(brand.name) || clean(d.name) || 'Business Card Designer',
    lang: d.lang,
    fonts,
    art,
  });
const titleOf = (d) => `Business card${d.name.trim() ? ` for ${clean(d.name)}` : ''}`;

/* ---------- card ---------- */
const radios = (name, items, render) =>
  items
    .map(
      ([id, label]) =>
        `<label><input type="radio" name="${name}" value="${id}">${render?.(id) ?? ''}${label}</label>`,
    )
    .join('');
const tiles = (name, items) =>
  items
    .map(
      (l) =>
        `<label><input type="radio" name="${name}" value="${l.id}"><canvas width="240" height="137" aria-hidden="true"></canvas><b>${l.name}</b>${l.use ? `<small>${l.use}</small>` : ''}</label>`,
    )
    .join('');
const options = (items) => items.map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
const swatch = (id) => `<i data-scheme="${id}"></i>`;
$('layouts').innerHTML = tiles('layout', LAYOUTS);
$('backs').innerHTML = tiles('back', BACKS);
$('schemes').innerHTML = radios('scheme', SCHEMES, swatch);
$('backSchemes').innerHTML = radios('backScheme', SCHEMES, swatch);
$('patterns').innerHTML = radios('pattern', PATTERNS);
$('fields').innerHTML = DETAILS.map(([id, label, max, { long, hint, type = 'text', ...more }]) => {
  const common = `id="f-${id}" maxlength="${max}"${hint ? ` aria-describedby="h-${id}"` : ''}${Object.entries(
    more,
  )
    .map(([k, v]) => ` ${k}="${v}"`)
    .join('')}`;
  return `<div class="f${long || id === 'name' ? ' wide' : ''}"><label for="f-${id}">${label}</label>${
    long ? `<textarea ${common} rows="2"></textarea>` : `<input ${common} type="${type}">`
  }${hint ? `<p class="hint" id="h-${id}">${hint}</p>` : ''}</div>`;
}).join('');
$('f-size').innerHTML = options(Object.entries(SIZES).map(([id, s]) => [id, `${s.name}, ${s.about}`]));
$('f-lang').innerHTML = $('f-backLang').innerHTML = options(Object.entries(LANGUAGES));
const papers = options(Object.entries(PAPERS).map(([id, p]) => [id, p.name]));
$('g-paper').innerHTML = $('t-paper').innerHTML = papers;

const GROUPS = ['layout', 'back', 'scheme', 'backScheme', 'pattern'];
const INPUTS = [
  ...PEOPLE,
  'code',
  'link',
  'headline',
  'message',
  'lang',
  'backLang',
  'size',
  'x',
  'y',
  'zoom',
];
const TICKS = ['tall', 'large'];
const find = (list, id) => list.find((l) => l.id === id) ?? list[0];

/** Shows the controls that this design uses. Words typed for another layout are kept. */
function showControls() {
  const front = find(LAYOUTS, card.layout);
  const back = find(BACKS, card.back);
  for (const name of GROUPS)
    for (const r of document.querySelectorAll(`input[name=${name}]`)) r.checked = r.value === card[name];
  for (const key of INPUTS) if ($(`f-${key}`).value !== String(card[key])) $(`f-${key}`).value = card[key];
  for (const key of TICKS) $(`f-${key}`).checked = card[key];
  $('photo').hidden = !front.photo;
  $('photo-pick').textContent = card.photo ? 'Choose another photo' : 'Choose a photo';
  $('photo-off').hidden = $('photo-moves').hidden = !card.photo;
  $('code').hidden = !usesCode(card);
  $('w-link').hidden = card.code !== 'link';
  $('back-words').hidden = ['brand', 'none'].includes(back.id);
  $('w-backScheme').hidden = back.id === 'none';
  $('w-pattern').hidden = !front.pattern && !back.pattern;
  $('w-tall').hidden = card.size === 'square';
  $('get-back').hidden = back.id === 'none';
  for (const el of document.querySelectorAll('[data-scheme]'))
    el.style.background = colorsOf(brand, el.dataset.scheme).bg;
}

let made;
let drawing = 0;
async function refresh() {
  const turn = ++drawing;
  const next = await loadFont(brand.font);
  if (turn !== drawing) return;
  fonts = next;
  made = layout(card);
  const guides = $('guides').checked;
  for (const side of ['front', 'back']) {
    const canvas = $(side);
    const s = made[side];
    if (side === 'back') $('back-box').hidden = !s;
    if (!s) continue;
    const extra = guides ? s.bleed * 2 : 0;
    canvas.width = Math.round((s.w + extra) * 4);
    canvas.height = Math.round((s.h + extra) * 4);
    paint(canvas, s, { fonts, images: made.images, bleed: guides, guides });
    canvas.setAttribute(
      'aria-label',
      `${side === 'front' ? 'Front' : 'Back'} of your card. ${s.reading || 'No words.'}`,
    );
  }
  showChecks();
  showPrint();
  thumbnails();
}
function showPrint() {
  const inches = (n) => String(Math.round((n / 72) * 1000) / 1000);
  const metric = (n) => String(Math.round((n * 25.4) / 72));
  const { w, h, bleed } = made.front;
  const size = ['eu', 'jp'].includes(card.size)
    ? `${metric(w)} × ${metric(h)} mm with ${metric(bleed)} mm of bleed`
    : `${inches(w)} × ${inches(h)} inches with ${inches(bleed)} inch of bleed`;
  $('shop-about').textContent =
    `${made.back ? 'Two pages, front and back' : 'One page'}. ${size} on every side, which is the extra color that gets trimmed off.`;
  const g = grid(made.front, $('g-paper').value);
  const stock =
    $('g-paper').value === 'letter' && card.size === 'us'
      ? ' It lines up with standard sheets of 10 perforated cards.'
      : '';
  $('sheet-about').textContent =
    `${g.each} cards on a sheet.${stock} Print at actual size${made.back ? ', on both sides, flipped on the long edge' : ''}.`;
}
const JUMP = { photo: 'f-photo', brand: '#brand' };
function showChecks() {
  const all = check(card, brand, made.report);
  const fixes = all.filter((c) => c.level === 'fix').length;
  const text = fixes ? `${plural(fixes, 'thing')} to fix before you print.` : 'Ready to print.';
  if ($('check-n').textContent !== text) $('check-n').textContent = text;
  const html = all
    .map(
      (c) =>
        `<li class="${c.level}"><b>${c.level === 'fix' ? 'Fix' : 'Tip'}</b><span>${esc(c.text)}</span>${
          c.field
            ? `<button type="button" class="link" data-jump="${c.field}">${{ brand: 'Open Brand', photo: 'Go to photo', code: 'Go to QR code', back: 'Go to back colors' }[c.field] ?? 'Go to field'}<span class="vh">: ${esc(c.text)}</span></button>`
            : ''
        }</li>`,
    )
    .join('');
  if (showChecks.html !== html) $('checks').innerHTML = showChecks.html = html;
}
const thumbnails = later(() => {
  // stand-in words, so that every choice shows its shape
  const d = { ...card };
  if (!d.name.trim()) Object.assign(d, { name: 'Your name', title: 'Job title', email: 'name@example.org' });
  if (!d.headline.trim() && !d.message.trim())
    Object.assign(d, { headline: 'A heading', message: 'A few words about what you do or how to get help.' });
  for (const [name, side] of [
    ['layout', 'front'],
    ['back', 'back'],
  ])
    for (const input of document.querySelectorAll(`input[name=${name}]`)) {
      const canvas = input.nextElementSibling;
      const choice = { ...d, [name]: input.value };
      if (input.value === 'visit' && choice.headline === 'A heading')
        Object.assign(choice, { headline: 'Your next visit', message: '' });
      let s = layout(choice)[side];
      // a blank back is plain white card
      s ??= {
        ...made.front,
        ops: [{ type: 'rect', x: 0, y: 0, w: made.front.w, h: made.front.h, fill: '#ffffff' }],
      };
      canvas.width = Math.round(s.w * 1.9);
      canvas.height = Math.round(s.h * 1.9);
      paint(canvas, s, { fonts, images: art });
    }
}, 120);

const keep = saver(async () => {
  card.saved = Date.now();
  const ok = await store.set(`card:${card.id}`, card);
  await store.set('current', card.id);
  if (!ok && !keep.warned) {
    keep.warned = true;
    say('This browser is not saving your work. Download your card and a backup before you leave.');
  }
});
const redraw = () =>
  refresh().catch((error) => {
    $('get-err').textContent = error.message;
  });
function changed() {
  redraw();
  keep();
}

for (const key of INPUTS)
  $(`f-${key}`).addEventListener('input', () => {
    const { value } = $(`f-${key}`);
    card[key] = typeof CARD[key] === 'number' ? Number(value) : value;
    if (['size', 'code'].includes(key)) {
      if (card.size === 'square') card.tall = false;
      showControls();
    }
    changed();
  });
for (const key of TICKS)
  $(`f-${key}`).addEventListener('change', () => {
    card[key] = $(`f-${key}`).checked;
    changed();
  });
for (const name of GROUPS)
  for (const r of document.querySelectorAll(`input[name=${name}]`))
    r.addEventListener('change', () => {
      card[name] = r.value;
      showControls();
      changed();
    });
$('guides').addEventListener('change', redraw);
$('g-paper').addEventListener('change', () => {
  store.set('paper', $('g-paper').value);
  showPrint();
});
async function setPhoto(data) {
  art.photo = data ? await picture(data) : null;
  Object.assign(card, { photo: data, x: 50, y: 50, zoom: 100 });
  showControls();
  changed();
}
/** Runs when a file is chosen, and shows any problem beside the button. */
const onFile = (id, errorId, work) =>
  $(id).addEventListener('change', async () => {
    const chosen = $(id).files[0];
    $(id).value = '';
    if (!chosen) return;
    $(errorId).textContent = '';
    try {
      await work(chosen);
    } catch (error) {
      $(errorId).textContent = error.message;
    }
  });
onFile('f-photo', 'photo-err', async (f) => {
  await setPhoto(await readPicture(f, { most: 2000, type: 'image/jpeg' }));
  say('Photo added.');
});
$('photo-off').addEventListener('click', async () => {
  await setPhoto(null);
  $('f-photo').focus();
  say('Photo removed.');
});
$('checks').addEventListener('click', (e) => {
  const to = e.target.closest('[data-jump]')?.dataset.jump;
  if (!to) return;
  if (to === 'brand') return void (location.hash = JUMP.brand);
  const el =
    to === 'back' ? document.querySelector('input[name=backScheme]:checked') : $(JUMP[to] ?? `f-${to}`);
  el.focus();
});

/** Runs a download, and shows any problem beside the buttons. */
const onGet = (id, work, errorId = 'get-err') =>
  $(id).addEventListener('click', async () => {
    $(errorId).textContent = '';
    $(id).disabled = true;
    try {
      await refresh();
      await work();
    } catch (error) {
      $(errorId).textContent = error.message;
    } finally {
      $(id).disabled = false;
      $(id).focus();
    }
  });
const fileOf = (d, end) => `${slug(d.name, 'my')}-${end}`;
const deliver = (name, blob) => {
  save(name, blob);
  say(`Downloaded ${name}.`);
};
onGet('get-shop', async () =>
  deliver(
    fileOf(card, 'business-card.pdf'),
    await pdf(shopPages([made], { marks: $('g-marks').checked }), titleOf(card)),
  ),
);
onGet('get-sheet', async () =>
  deliver(
    fileOf(card, 'card-sheet.pdf'),
    await pdf(sheetPages([made], { paper: $('g-paper').value }), `${titleOf(card)}, full sheet`),
  ),
);
for (const side of ['front', 'back'])
  onGet(`get-${side}`, async () =>
    deliver(
      fileOf(card, `card-${side}.png`),
      await toBlob(draw(made, side, Math.round((made[side].w * 600) / 72))),
    ),
  );
const contactFile = (d) => new Blob([vcard(d, brand)], { type: 'text/vcard' });
onGet('get-vcf', async () => {
  if (!card.name.trim()) throw new Error('Add a name first.');
  deliver(fileOf(card, 'contact.vcf'), contactFile(card));
});

async function openCard(d) {
  card = { ...CARD, ...d };
  art.photo = card.photo ? await picture(card.photo).catch(() => null) : null;
  if (!art.photo) card.photo = null;
  showControls();
  await redraw();
}
const fresh = (d = {}) => ({
  ...CARD,
  ...d,
  id: crypto.randomUUID?.() ?? String(Date.now() + Math.random()),
});

/* ---------- brand ---------- */
const COLORS = [
  ['bg', 'Background'],
  ['ink', 'Text'],
  ['accent', 'Accent'],
];
$('colors').innerHTML = COLORS.map(
  ([k, name]) =>
    `<div class="f"><label for="c-${k}">${name}</label><div class="color"><input type="color" id="p-${k}" aria-label="${name} color picker"><input id="c-${k}" spellcheck="false" autocomplete="off" aria-describedby="color-err"></div></div>`,
).join('');
$('sets').innerHTML = PALETTES.map(
  ([name, ...c], i) =>
    `<li><button type="button" data-set="${i}"><i aria-hidden="true">${c.map((x) => `<span style="background:${x}"></span>`).join('')}</i>${name}</button></li>`,
).join('');
function showBrand() {
  $('b-name').value = brand.name;
  $('b-show').checked = brand.showName;
  $('b-tile').checked = brand.tile;
  $('logo-options').hidden = $('logo-off').hidden = !brand.logo;
  $('logo-pick').textContent = brand.logo ? 'Choose another logo' : 'Choose a logo';
  for (const [k] of COLORS) $(`p-${k}`).value = $(`c-${k}`).value = brand[k];
  $('fonts').innerHTML = Object.entries(FONTS)
    .map(
      ([id, [file, name, about]]) =>
        `<label><input type="radio" name="font" value="${id}"${brand.font === id ? ' checked' : ''}><span><b style="font-family:'Card ${file}'">${name}</b><small>${about}</small></span></label>`,
    )
    .join('');
  // each name is shown in its own font as it arrives
  for (const id of Object.keys(FONTS)) loadFont(id).catch(() => {});
  showSamples();
}
async function showSamples() {
  fonts = await loadFont(brand.font);
  const person = card.name.trim() ? card : { ...CARD, ...EXAMPLES[0][1] };
  const sample = { ...CARD, ...Object.fromEntries(PEOPLE.map((k) => [k, person[k]])) };
  $('samples').replaceChildren(
    ...[
      [{ layout: 'panel', pattern: 'rings' }, 'front'],
      [{ back: 'brand', pattern: 'tiles', backScheme: 'main' }, 'back'],
      [{ layout: 'band', scheme: 'accent' }, 'front'],
    ].map(([look, side]) => hidden(draw(layout({ ...sample, ...look }), side, 840))),
  );
  const notes = [];
  const text = contrast(brand.ink, brand.bg);
  const main = colorsOf(brand, 'main');
  if (text < 4.5)
    notes.push(
      `Your text and background colors have ${text.toFixed(1)} to 1 contrast, and WCAG asks for at least 4.5 to 1. Cards use ${main.ink === '#ffffff' ? 'white' : ['#14171c', '#000000'].includes(main.ink) ? 'near-black' : main.ink} text on this background instead.`,
    );
  else notes.push(`Your text has ${text.toFixed(1)} to 1 contrast, which meets WCAG AA.`);
  if (contrast(brand.accent, brand.bg) < 4.5)
    notes.push('Your accent is hard to read as text on the background, so it is used only for shapes there.');
  $('color-note').textContent = notes.join(' ');
}
const keepBrand = saver(() => store.set('brand', brand));
function brandChanged() {
  showSamples();
  keepBrand();
  showControls();
  redraw();
}
$('b-name').addEventListener('input', () => {
  brand.name = $('b-name').value;
  brandChanged();
});
for (const [id, key] of [
  ['b-show', 'showName'],
  ['b-tile', 'tile'],
])
  $(id).addEventListener('change', () => {
    brand[key] = $(id).checked;
    brandChanged();
  });
for (const [k, name] of COLORS) {
  $(`p-${k}`).addEventListener('input', () => {
    brand[k] = $(`c-${k}`).value = $(`p-${k}`).value;
    brandChanged();
  });
  $(`c-${k}`).addEventListener('change', () => {
    const color = readHex($(`c-${k}`).value);
    $(`c-${k}`).setAttribute('aria-invalid', String(!color));
    $('color-err').textContent = color ? '' : `${name}: use a color code with 3 or 6 digits, like #0c3a34.`;
    if (!color) return;
    brand[k] = $(`p-${k}`).value = $(`c-${k}`).value = color;
    brandChanged();
  });
}
$('sets').addEventListener('click', (e) => {
  const set = PALETTES[e.target.closest('[data-set]')?.dataset.set];
  if (!set) return;
  [brand.bg, brand.ink, brand.accent] = set.slice(1);
  for (const [k] of COLORS) {
    $(`p-${k}`).value = $(`c-${k}`).value = brand[k];
    $(`c-${k}`).removeAttribute('aria-invalid');
  }
  $('color-err').textContent = '';
  brandChanged();
  say(`${set[0]} colors applied.`);
});
$('fonts').addEventListener('change', (e) => {
  brand.font = e.target.value;
  brandChanged();
});
onFile('b-logo', 'logo-err', async (f) => {
  brand.logo = await readPicture(f, { most: 1600, type: 'image/png' });
  art.logo = await picture(brand.logo);
  showBrand();
  brandChanged();
  say('Logo added.');
});
$('logo-off').addEventListener('click', () => {
  brand.logo = art.logo = null;
  showBrand();
  brandChanged();
  $('b-logo').focus();
  say('Logo removed.');
});
$('brand-save').addEventListener('click', () => {
  save(
    `${slug(brand.name)}-brand.json`,
    new Blob([JSON.stringify({ kind: 'business-card-designer-brand', brand })], { type: 'application/json' }),
  );
  say('Brand file downloaded.');
});

/** Keeps only the settings this app knows, with the right types, from a file someone opens. */
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const only = (base, given) =>
  Object.fromEntries(
    Object.entries(base).map(([k, v]) => [k, typeof given?.[k] === typeof v && v !== null ? given[k] : v]),
  );
const BAD_BRAND = 'This isn’t a brand file from Business Card Designer or OG Image Builder.';
function cleanBrand(given) {
  if (!given || typeof given !== 'object') throw new Error(BAD_BRAND);
  const b = only(BRAND, given);
  for (const [k] of COLORS) b[k] = readHex(b[k]) ?? BRAND[k];
  b.name = b.name.slice(0, 80);
  b.logo = PICTURE.test(given.logo) ? given.logo : null;
  if (!Object.hasOwn(FONTS, b.font)) b.font = BRAND.font;
  return b;
}
function cleanCard(given) {
  const d = { ...only(CARD, given), id: fresh().id };
  for (const [k, , max] of DETAILS) d[k] = d[k].slice(0, max);
  d.headline = d.headline.slice(0, 80);
  d.message = d.message.slice(0, 400);
  d.photo = PICTURE.test(given?.photo) ? given.photo : null;
  d.layout = find(LAYOUTS, d.layout).id;
  d.back = find(BACKS, d.back).id;
  for (const [k, list] of [
    ['size', SIZES],
    ['lang', LANGUAGES],
    ['backLang', LANGUAGES],
    ['pattern', Object.fromEntries(PATTERNS)],
    ['scheme', Object.fromEntries(SCHEMES)],
    ['backScheme', Object.fromEntries(SCHEMES)],
    ['code', { contact: 1, web: 1, link: 1 }],
  ])
    if (!Object.hasOwn(list, d[k])) d[k] = CARD[k];
  if (d.size === 'square') d.tall = false;
  for (const [k, low, high] of [
    ['x', 0, 100],
    ['y', 0, 100],
    ['zoom', 100, 300],
  ])
    d[k] = Math.min(high, Math.max(low, d[k])) || low;
  return d;
}
const readJson = async (f, message) => {
  try {
    return JSON.parse(await f.text());
  } catch {
    throw new Error(message);
  }
};
async function openBrand(next) {
  const logo = next.logo ? await picture(next.logo) : null;
  brand = next;
  art.logo = logo;
  showBrand();
}
onFile('brand-open', 'brand-err', async (f) => {
  const data = await readJson(f, BAD_BRAND);
  if (!['business-card-designer-brand', 'og-image-builder-brand'].includes(data?.kind))
    throw new Error(BAD_BRAND);
  await openBrand(cleanBrand(data.brand));
  brandChanged();
  say(
    data.brand.font === 'custom'
      ? 'Brand file opened. Its own font can’t be used here, so choose another.'
      : 'Brand file opened.',
  );
});

/* ---------- team ---------- */
const MOST = 200;
let people = [];
$('t-hint').textContent = `Columns you can use: ${COLUMNS.map(
  (c) => ({ creds: 'credentials', title: 'job title', team: 'department', web: 'website' })[c] ?? c,
).join(', ')}.`;
function showTeam() {
  $('t-paper').value = $('g-paper').value;
  if (people.length) listPeople();
}
const fromRow = (row) => ({
  ...card,
  photo: null,
  ...Object.fromEntries(PEOPLE.map((k) => [k, ''])),
  web: card.web,
  address: card.address,
  ...row,
});
const teamCards = () =>
  people.map((row) => ({ d: fromRow(row), made: layout(fromRow(row), { assets: teamArt() }) }));
const teamArt = () => ({ logo: art.logo, photo: null });
/** Gives every person a file name that nobody else has. */
function fileNames() {
  const taken = new Set();
  return people.map((row) => {
    const base = slug(row.name ?? '', 'card');
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
    taken.add(name);
    return name;
  });
}
let listing = 0;
async function listPeople() {
  const turn = ++listing;
  fonts = await loadFont(brand.font);
  if (turn !== listing) return;
  let bad = 0;
  const items = [];
  for (const [i, row] of people.entries()) {
    const d = fromRow(row);
    const m = layout(d, { assets: teamArt() });
    const fixes = check(d, brand, m.report).filter(
      (c) => c.level === 'fix' && !['brand', 'photo'].includes(c.field),
    );
    if (fixes.length) bad++;
    const li = document.createElement('li');
    li.innerHTML = `<div><b>${esc(clean(d.name) || 'No name')}</b><small class="mut">${esc(clean(d.title))}</small>${fixes.map((c) => `<small class="err">Fix: ${esc(c.text)}</small>`).join('')}</div>`;
    li.prepend(hidden(draw(m, 'front', 600)));
    items.push(li);
    if (i % 20 === 19) await new Promise((r) => setTimeout(r));
    if (turn !== listing) return;
  }
  $('t-list').replaceChildren(...items);
  $('t-out').hidden = false;
  const notes = [
    `${plural(people.length, 'card')}.`,
    bad
      ? `${bad} ${bad === 1 ? 'has' : 'have'} something to fix. Change your list, then choose Show the cards again.`
      : 'Everything fits.',
  ];
  if (card.layout === 'photo') notes.push('Team cards can’t have photos, so choose another layout first.');
  if (brand.name.trim() === BRAND.name && !brand.logo)
    notes.push('Before you download, add your organization’s name on the Brand page.');
  $('t-n').textContent = notes.join(' ');
}
async function readTeam() {
  const { people: found, ignored, noName } = readPeople($('t-text').value);
  const problem = noName
    ? 'Add column names in the first row. One of them must be “name”.'
    : !found.length
      ? 'Add at least one person, below a row of column names.'
      : found.length > MOST
        ? `This list has ${found.length} people. Split it into lists of ${MOST} or fewer.`
        : '';
  $('t-err').textContent = problem;
  if (problem) return void $('t-text').focus();
  people = found;
  await listPeople();
  if (ignored.length) $('t-n').textContent += ` Columns not used: ${ignored.join(', ')}.`;
  $('h-out').focus();
}
$('t-read').addEventListener('click', readTeam);
onFile('t-file', 't-err', async (f) => {
  if (/\.xlsx?$/i.test(f.name)) throw new Error('In your spreadsheet app, save the file as CSV first.');
  $('t-text').value = await f.text();
  await readTeam();
});
$('t-sample').addEventListener('click', () => {
  const heads = COLUMNS.map((c) => c);
  const rows = EXAMPLES.slice(0, 2).map(([, d]) => COLUMNS.map((c) => d[c] ?? ''));
  save('sample-team.csv', new Blob([toCsv([heads, ...rows])], { type: 'text/csv' }));
  say('Sample CSV downloaded.');
});
onGet(
  't-zip',
  async () => {
    const bar = $('t-bar');
    bar.hidden = false;
    say('Making cards.');
    try {
      const names = fileNames();
      const files = [];
      for (const [i, { d, made: m }] of teamCards().entries()) {
        const blob = await pdf(shopPages([m], { marks: $('g-marks').checked }), titleOf(d), d);
        files.push([`${names[i]}.pdf`, new Uint8Array(await blob.arrayBuffer())]);
        if (d.name.trim())
          files.push([`${names[i]}.vcf`, new Uint8Array(await contactFile(d).arrayBuffer())]);
        bar.value = (i + 1) / people.length;
      }
      save('business-cards.zip', new Blob(zip(files), { type: 'application/zip' }));
      say(`Downloaded cards for ${plural(people.length, 'person', 'people')}.`);
    } finally {
      bar.hidden = true;
      bar.value = 0;
    }
  },
  't-err',
);
onGet(
  't-sheet',
  async () =>
    deliver(
      'business-card-sheets.pdf',
      await pdf(
        sheetPages(
          teamCards().map((t) => t.made),
          { paper: $('t-paper').value, copies: Number($('t-copies').value) },
        ),
        `Business cards for ${plural(people.length, 'person', 'people')}${brand.name.trim() ? ` at ${clean(brand.name)}` : ''}`,
      ),
    ),
  't-err',
);

/* ---------- saved cards ---------- */
async function allCards() {
  const ids = (await store.keys()).filter((k) => String(k).startsWith('card:'));
  return (await Promise.all(ids.map(store.get)))
    .filter(Boolean)
    .sort((a, b) => (b.saved ?? 0) - (a.saved ?? 0));
}
const nameOf = (d) => clean(d.name) || 'Untitled card';
async function showSaved() {
  fonts = await loadFont(brand.font);
  const cards = await allCards();
  const items = await Promise.all(
    cards.map(async (d) => {
      const li = document.createElement('li');
      const name = esc(nameOf(d));
      li.innerHTML = `<b>${name}</b><div class="row">${[
        ['open', 'Edit'],
        ['copy', 'Copy'],
        ['delete', 'Delete'],
      ]
        .map(
          ([a, t]) =>
            `<button type="button" data-do="${a}" data-id="${esc(d.id)}">${t}<span class="vh"> ${name}</span></button>`,
        )
        .join('')}</div>`;
      const photo = d.photo ? await picture(d.photo).catch(() => null) : null;
      li.prepend(hidden(draw(layout({ ...CARD, ...d }, { assets: { ...art, photo } }), 'front', 600)));
      return li;
    }),
  );
  $('saved').replaceChildren(...items);
  $('examples').replaceChildren(
    ...EXAMPLES.map(([name, d], i) => {
      const li = document.createElement('li');
      const m = layout({ ...CARD, ...d }, { assets: teamArt() });
      li.innerHTML = `<div class="pair"></div><b>${name}</b><button type="button" data-example="${i}">Use<span class="vh"> the ${name.toLowerCase()} example</span></button>`;
      li.firstChild.append(hidden(draw(m, 'front', 420)), hidden(draw(m, 'back', 420)));
      return li;
    }),
  );
}
/** Saves now, so that an edit made a moment ago isn't lost when another card opens. */
const settle = () => (card.id ? store.set(`card:${card.id}`, card) : null);
async function edit(d) {
  await settle();
  await openCard(d);
  await store.set(`card:${card.id}`, card);
  await store.set('current', card.id);
  location.hash = '#card';
}
$('new').addEventListener('click', () =>
  edit(
    fresh({
      ...Object.fromEntries(
        ['web', 'address', 'size', 'tall', 'layout', 'scheme', 'back', 'backScheme', 'pattern'].map((k) => [
          k,
          card[k],
        ]),
      ),
      saved: Date.now(),
    }),
  ),
);
$('examples').addEventListener('click', (e) => {
  const i = e.target.closest('[data-example]')?.dataset.example;
  if (i) edit(fresh({ ...EXAMPLES[i][1], saved: Date.now() }));
});
const ask = (title, text, yes, no = 'Keep it') =>
  new Promise((resolve) => {
    $('ask-h').textContent = title;
    $('ask-p').textContent = text;
    $('ask-yes').textContent = yes;
    $('ask-no').textContent = no;
    const box = $('ask');
    let answer = false;
    $('ask-yes').onclick = () => ((answer = true), box.close());
    $('ask-no').onclick = () => box.close();
    box.onclose = () => resolve(answer);
    box.showModal();
  });
$('saved').addEventListener('click', async (e) => {
  const { do: action, id } = e.target.closest('[data-do]')?.dataset ?? {};
  if (!action) return;
  const d = id === card.id ? card : await store.get(`card:${id}`);
  if (action === 'open') return edit(d);
  if (action === 'copy') {
    const copy = fresh({ ...d, saved: Date.now() });
    await store.set(`card:${copy.id}`, copy);
    await showSaved();
    $('saved').querySelector(`[data-id="${copy.id}"]`).focus();
    return say('Copy made.');
  }
  if (
    !(await ask(
      'Delete this card?',
      `“${nameOf(d)}” will be removed from this browser. This can’t be undone.`,
      'Delete',
    ))
  )
    return;
  await store.remove(`card:${id}`);
  if (id === card.id) {
    card.id = null;
    const next = (await allCards())[0];
    await openCard(next ?? fresh(EXAMPLES[0][1]));
    await store.set('current', card.id);
  }
  await showSaved();
  $('h-saved').focus();
  say('Card deleted.');
});
$('backup').addEventListener('click', async () => {
  await settle();
  const data = { kind: 'business-card-designer-backup', brand, cards: await allCards() };
  save('business-card-designer-backup.json', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  say('Backup downloaded.');
});
onFile('restore', 'saved-err', async (f) => {
  const message = 'This isn’t a backup from Business Card Designer.';
  const data = await readJson(f, message);
  if (data?.kind !== 'business-card-designer-backup' || !Array.isArray(data.cards)) throw new Error(message);
  const next = cleanBrand(data.brand);
  const same =
    JSON.stringify(only(BRAND, next)) === JSON.stringify(only(BRAND, brand)) && next.logo === brand.logo;
  if (
    !same &&
    (await ask(
      'Use the brand from this backup?',
      'It will replace the name, logo, colors and font you have now.',
      'Use the backup’s brand',
      'Keep my brand',
    ))
  ) {
    await openBrand(next);
    brandChanged();
  }
  for (const given of data.cards) {
    const d = { ...cleanCard(given), saved: Number(given.saved) || Date.now() };
    await store.set(`card:${d.id}`, d);
  }
  await showSaved();
  say(`${plural(data.cards.length, 'card')} added from the backup.`);
});
$('wipe').addEventListener('click', async () => {
  if (
    !(await ask(
      'Delete everything?',
      'This removes your brand and every card from this browser. It can’t be undone.',
      'Delete everything',
      'Keep my work',
    ))
  )
    return;
  for (const k of await store.keys()) await store.remove(k);
  brand = { ...BRAND };
  art.logo = null;
  showBrand();
  await openCard(fresh(EXAMPLES[0][1]));
  await showSaved();
  $('h-saved').focus();
  say('Everything was deleted.');
});

/* ---------- moving between pages ---------- */
const VIEWS = {
  card: ['Design a business card', () => {}],
  brand: ['Your brand', showBrand],
  team: ['Make cards for a team', showTeam],
  saved: ['My cards', async () => (await settle(), await showSaved())],
};
const home = document.title;
async function go(focus = true) {
  const id = location.hash.slice(1);
  if (id === 'main') return;
  const view = VIEWS[id] ? id : 'card';
  for (const v of Object.keys(VIEWS)) {
    $(`v-${v}`).hidden = v !== view;
    const link = document.querySelector(`header a[href="#${v}"]`);
    if (v === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = view === 'card' ? home : `${VIEWS[view][0]} | Business Card Designer`;
  if (focus) {
    scrollTo(0, 0);
    $(`h-${view}`).focus({ preventScroll: true });
  }
  await VIEWS[view][1]();
}
addEventListener('hashchange', () => go());
$('skip').addEventListener('click', (e) => {
  e.preventDefault();
  $('main').focus();
});

/* ---------- start ---------- */
// A4 for everyone outside the countries that use Letter paper, until someone chooses.
const region = new Intl.Locale(navigator.language).region;
const metricHome = region && !['US', 'CA', 'MX', 'PH', 'CL', 'CO', 'PR'].includes(region);
$('g-paper').value = (await store.get('paper').catch(() => null)) ?? (metricHome ? 'a4' : 'letter');
const savedBrand = await store.get('brand').catch(() => null);
if (savedBrand) await openBrand({ ...BRAND, ...savedBrand }).catch(() => {});
const current = await store.get('current').catch(() => null);
const last = current && (await store.get(`card:${current}`).catch(() => null));
await openCard(last || fresh(EXAMPLES[0][1]));
await go(false);
document.documentElement.dataset.ready = '';
