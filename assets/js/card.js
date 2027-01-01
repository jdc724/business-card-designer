// Lays out one side of a card as a list of drawing steps, measured in points from the trimmed corner.
// canvas.js and pdf.js draw the same list, so what you see is what prints. Nothing here touches the page.
import { contrast, mix, readable } from './color.js';
import { clean, codeOf } from './contact.js';
import { LAYOUTS, SIZES } from './data.js';

const EDGE = 14; // blank space at the edge, a little more than the 1/8 inch printers ask for
const TEXT = 8.5;
const SMALLEST = 0.6; // below this share of the normal size, words are cut instead

export const sizeOf = (d) => {
  const { w, h, bleed } = SIZES[d.size] ?? SIZES.us;
  return d.tall ? { w: h, h: w, bleed } : { w, h, bleed };
};

/** The colors for one side. Words always get a color that can be read on a flat background. */
export function colorsOf(brand, scheme) {
  const spare = ['#14171c', '#ffffff', '#000000']; // one of these always reaches 4.5 to 1
  let { bg, accent } = brand;
  let inks = [brand.ink, ...spare];
  if (scheme === 'light') {
    bg = '#ffffff';
    inks = [brand.bg, brand.ink, ...spare];
    if (contrast(accent, bg) < 1.5) accent = contrast(brand.bg, bg) >= 1.5 ? brand.bg : '#14171c';
  } else if (scheme === 'accent') {
    bg = brand.accent;
    accent = brand.bg;
    inks = [brand.bg, brand.ink, ...spare];
  }
  const ink = readable(bg, inks);
  return { bg, ink, accent, label: contrast(accent, bg) >= 4.5 ? accent : ink };
}

/* ---------- words ---------- */
const rtl = (text) => /^[^\p{L}]*[\u0590-\u08ff\ufb1d-\ufefc]/u.test(text);
const letters = (s) => [...new Intl.Segmenter().segment(s)].map((x) => x.segment);
const unspaced = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\u0e00-\u0e7f]/;
export const tidy = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '');

/**
 * Lays out one side.
 * kit: { fonts: { r, b }, foreign(text, bold) } where foreign measures words that the font can't show.
 * assets: { logo, photo } as { width, height }, or null.
 */
export function lay(d, brand, side, assets, kit) {
  const { w: W, h: H, bleed } = sizeOf(d);
  const tall = H >= W * 0.95;
  const layout = LAYOUTS.find((l) => l.id === d.layout) ?? LAYOUTS[0];
  const c = colorsOf(brand, side === 'back' ? d.backScheme : d.scheme);
  const other = colorsOf(brand, (side === 'back' ? d.backScheme : d.scheme) === 'light' ? 'main' : 'light');
  const ops = [];
  const report = { cut: new Map(), small: 99, foreign: new Set(), code: 0, photo: 0, logo: 0 };
  const start = d.large ? 1.2 : 1;
  const org = clean(tidy(brand.name));
  const lang = side === 'back' ? d.backLang : d.lang;

  /* ---------- measuring ---------- */
  const fontOf = (bold) => (bold ? kit.fonts.b : kit.fonts.r);
  // a paragraph with even one letter that the font lacks is drawn whole in another font
  const covers = (t, bold) => fontOf(bold).has(t.replace(/\n/g, ''));
  const width = (t, size, bold, own = covers(t, bold)) =>
    (own ? fontOf(bold).place(t).w : kit.foreign(t, bold)) * size;

  function wrap(text, size, bold, max) {
    const own = covers(text, bold);
    const lines = [];
    let broken = false;
    for (const part of text.split('\n')) {
      let line = '';
      const push = () => {
        if (line.trim()) lines.push(line.trim());
        line = '';
      };
      for (const word of part.trim().split(/(?<=\s)/)) {
        if (width((line + word).trimEnd(), size, bold, own) <= max) {
          line += word;
          continue;
        }
        if (line && !unspaced.test(word)) push();
        if (width(word.trimEnd(), size, bold, own) <= max && !unspaced.test(word)) line = word;
        else {
          // a long email or web address breaks after a mark before it breaks inside a word
          const marked = /[@./_-]/.test(word) && !unspaced.test(word);
          if (!unspaced.test(word)) broken = true;
          for (const bit of marked ? word.split(/(?<=[@./_-])/) : [word])
            if (marked && width((line + bit).trimEnd(), size, bold, own) <= max) line += bit;
            else {
              if (marked) push();
              for (const l of letters(bit)) {
                if (line && width((line + l).trimEnd(), size, bold, own) > max) push();
                line += l;
              }
            }
        }
      }
      push();
    }
    return { lines, broken };
  }

  /**
   * One paragraph that is ready to place. `over` means it needs a smaller size.
   * With `last`, it is cut to fit instead.
   */
  function words(
    name,
    field,
    text,
    { w, size, bold = false, rows = 1, leading = 1.28, gap = 0, tag = 'P', even = 0.5 },
  ) {
    return (last) => {
      const t = tidy(text).trim();
      if (!t) return null;
      const own = covers(t, bold);
      let { lines, broken } = wrap(t, size, bold, w);
      // even out the line lengths, so no word is left alone on the last line
      if (even && lines.length > 1 && lines.length <= 8 && !broken)
        for (let max = w * 0.97; max > w * even; max -= w * 0.03) {
          const next = wrap(t, size, bold, max);
          if (next.broken || next.lines.length > lines.length) break;
          ({ lines } = next);
        }
      const over = broken || lines.length > rows;
      // an email may break after a mark, but a word cut in two needs attention
      let cut = Boolean(last && broken && !/[@/]/.test(t));
      if (last && lines.length > rows) {
        cut = true;
        lines = lines.slice(0, rows);
        let end = lines[rows - 1];
        while (end && width(`${end}…`, size, bold, own) > w) end = letters(end).slice(0, -1).join('');
        lines[rows - 1] = `${end.trimEnd()}…`;
      }
      return {
        name,
        field,
        tag,
        size,
        bold,
        leading,
        gap,
        over,
        cut,
        own,
        lines: lines.map((l) => ({ t: l, w: width(l, size, bold, own) })),
        h: lines.length * size * leading,
      };
    };
  }
  const heightOf = (items) => items.reduce((n, t, i) => n + (i ? t.gap : 0) + t.h, 0);

  function text(t, x, y, w, color, align = 'start', as = lang) {
    if (t.cut) report.cut.set(t.name, t.field);
    report.small = Math.min(report.small, t.size);
    const lines = t.lines.map((l, i) => {
      const right = align === 'end' || (align === 'start' && rtl(l.t));
      if (!t.own)
        for (const ch of l.t) if (!fontOf(t.bold).cmap.has(ch.codePointAt(0))) report.foreign.add(ch);
      return {
        ...l,
        x: align === 'center' ? x + (w - l.w) / 2 : right ? x + w - l.w : x,
        y: y + t.size * (t.leading * i + t.leading / 2 + 0.35),
      };
    });
    ops.push({
      type: 'text',
      tag: t.tag,
      size: t.size,
      bold: t.bold,
      color,
      lines,
      foreign: !t.own,
      name: t.name,
      lang: as,
    });
  }
  function place(items, x, y, w, color, align) {
    items.forEach((t, i) => {
      if (i) y += t.gap;
      text(t, x, y, w, t.name === 'job title' ? color.label : color.ink, align);
      y += t.h;
    });
    return y;
  }

  /* ---------- shapes ---------- */
  const rect = (x, y, w, h, fill) => ops.push({ type: 'rect', x, y, w, h, fill });
  const K = 0.5523;
  const circle = (cx, cy, r) => [
    ['M', cx + r, cy],
    ['C', cx + r, cy + r * K, cx + r * K, cy + r, cx, cy + r],
    ['C', cx - r * K, cy + r, cx - r, cy + r * K, cx - r, cy],
    ['C', cx - r, cy - r * K, cx - r * K, cy - r, cx, cy - r],
    ['C', cx + r * K, cy - r, cx + r, cy - r * K, cx + r, cy],
    ['Z'],
  ];
  /** A quarter of a circle, with its corner at cx, cy. sx and sy say which way it opens. */
  const quarter = (cx, cy, r, sx, sy) => [
    ['M', cx, cy],
    ['L', cx + r * sx, cy],
    ['C', cx + r * sx, cy + r * K * sy, cx + r * K * sx, cy + r * sy, cx, cy + r * sy],
    ['Z'],
  ];
  function pattern(kind, x, y, w, h, color) {
    if (kind === 'none') return;
    const tone = {
      1: color.accent,
      2: mix(color.bg, color.ink, 0.14),
      3: mix(color.bg, color.accent, 0.45),
    };
    const inside = [];
    const fill = (path, t) => inside.push({ type: 'path', path, fill: tone[t] });
    const short = Math.min(w, h);
    if (kind === 'hills')
      [2, 3, 1].forEach((t, i) => {
        const top = (at) =>
          y + h * (0.3 + i * 0.24) + h * 0.1 * Math.sin((at / short) * (2.6 - i * 0.5) + i * 2.1 + 0.6);
        const path = [['M', x, y + h]];
        for (let at = 0; at <= w + 3; at += 3) path.push(['L', x + at, top(at)]);
        fill([...path, ['L', x + w + 3, y + h], ['Z']], t);
      });
    if (kind === 'rings') {
      const step = Math.hypot(w, h) / 8.5;
      [3, 2, 1, 3, 1, 2, 1].forEach((t, i) =>
        inside.push({
          type: 'path',
          path: circle(x + w, y + h, step * (7.2 - i)),
          stroke: tone[t],
          line: step * 0.5,
        }),
      );
    }
    if (kind === 'tiles') {
      const s = short / Math.max(2, Math.round(short / 32));
      const turns = [0, 3, 1, 2, 2, 0, 3, 1, 1, 2, 0, 3, 0];
      for (let r = 0, i = 0; r * s < h - 0.1; r++)
        for (let k = 0; k * s < w - 0.1; k++, i++) {
          const turn = turns[(i * 5 + r * 3) % turns.length];
          const [sx, sy] = [turn % 2 ? -1 : 1, turn > 1 ? -1 : 1];
          const [cx, cy] = [x + w - (k + (sx > 0 ? 1 : 0)) * s, y + (r + (sy > 0 ? 0 : 1)) * s];
          fill(quarter(cx, cy, s, sx, sy), [1, 2, 3, 2, 1, 3, 2][(i * 3 + r) % 7]);
        }
    }
    if (kind === 'steps') {
      const n = Math.max(4, Math.round(w / 20));
      const s = w / n;
      for (let i = 0; i < n; i++) {
        const up = h * (0.16 + (0.74 * (i + 1)) / n);
        inside.push({ type: 'rect', x: x + s * i, y: y + h - up, w: s + 0.3, h: up, fill: tone[2] });
        inside.push({
          type: 'rect',
          x: x + s * i,
          y: y + h - up,
          w: s + 0.3,
          h: h / n,
          fill: tone[i % 2 ? 3 : 1],
        });
      }
    }
    if (kind === 'dots') {
      const s = 9;
      for (let dy = s / 2; dy < h; dy += s)
        for (let dx = s / 2; dx < w; dx += s) {
          const near = (1 - dx / w) * 0.55 + (1 - dy / h) * 0.45;
          const r = s * 0.5 * near * 1.15;
          if (r > 0.4) fill(circle(x + w - dx, y + h - dy, Math.min(r, s * 0.46)), near > 0.5 ? 1 : 3);
        }
    }
    ops.push({ type: 'clip', x, y, w, h, ops: inside });
  }

  /* ---------- logo, photo and code ---------- */
  /** The logo, the organization's name, or both. Returns its size and a way to place it. */
  function mark(maxW, maxH, { size = 10, rows = 2, align = 'start' } = {}) {
    const { logo } = assets;
    const parts = [];
    let [w, h] = [0, 0];
    const label = !logo || brand.showName ? org : '';
    const fitName = (room, high, big) => {
      for (let s = big; ; s -= 0.25) {
        const last = s <= 7;
        const t = words('organization name', 'brand', label, {
          w: room,
          size: s,
          bold: true,
          rows,
          leading: 1.15,
        })(last);
        if (!t || last || (!t.over && t.h <= high)) return t;
      }
    };
    if (logo) {
      const pad = brand.tile ? 4 : 0;
      const beside = label && align !== 'center' && maxW >= 110;
      const under = label && !beside ? fitName(maxW, Math.min(26, maxH * 0.55), Math.min(size, 10)) : null;
      const s = Math.min(
        ((beside ? maxW * 0.45 : maxW) - pad * 2) / logo.width,
        (maxH - pad * 2 - (under ? under.h + 3 : 0)) / logo.height,
      );
      const [lw, lh] = [logo.width * s, logo.height * s];
      report.logo = Math.max(report.logo, 72 / s);
      [w, h] = [lw + pad * 2, lh + pad * 2];
      const t = under ?? (label ? fitName(maxW - w - 7, maxH, Math.min(size, 10)) : null);
      const box = { lw, lh, w, h };
      const textW = t ? Math.max(...t.lines.map((l) => l.w)) : 0;
      if (t && beside) [w, h] = [w + 7 + textW, Math.max(h, t.h)];
      else if (t) [w, h] = [Math.max(w, textW), h + 3 + t.h];
      parts.push((x, y, color) => {
        const lx = align === 'center' ? x + (w - box.w) / 2 : x;
        const ly = beside ? y + (h - box.h) / 2 : y;
        if (pad) ops.push({ type: 'rect', x: lx, y: ly, w: box.w, h: box.h, r: 3, fill: '#ffffff' });
        ops.push({
          type: 'image',
          key: 'logo',
          x: lx + pad,
          y: ly + pad,
          w: box.lw,
          h: box.lh,
          alt: `${org || 'Organization'} logo`,
        });
        if (t && beside) text(t, x + box.w + 7, y + (h - t.h) / 2, textW, color.ink);
        else if (t) text(t, x, y + box.h + 3, w, color.ink, align);
      });
    } else if (label) {
      const t = fitName(maxW, maxH, size);
      if (t) {
        [w, h] = [Math.max(...t.lines.map((l) => l.w)), t.h];
        parts.push((x, y, color) => text(t, x, y, w, color.ink, align === 'end' ? 'start' : align));
      }
    }
    return { w, h, draw: (x, y, color = c) => parts.forEach((p) => p(x, y, color)) };
  }
  function photo(x, y, w, h) {
    const img = assets.photo;
    if (!img) {
      // stands in until someone adds a photo
      const r = Math.min(w, h) * 0.2;
      const [cx, cy] = [x + w / 2, y + h * 0.42];
      const fill = mix(c.bg, c.ink, 0.45);
      rect(x, y, w, h, mix(c.bg, c.ink, 0.2));
      return ops.push({
        type: 'clip',
        x,
        y,
        w,
        h,
        ops: [
          { type: 'path', path: circle(cx, cy, r), fill },
          { type: 'path', path: circle(cx, cy + r * 3.3, r * 2), fill },
        ],
      });
    }
    const s = Math.max(w / img.width, h / img.height) * (d.zoom / 100);
    report.photo = 72 / s;
    ops.push({
      type: 'image',
      key: 'photo',
      clip: { x, y, w, h },
      x: x + ((w - img.width * s) * d.x) / 100,
      y: y + ((h - img.height * s) * d.y) / 100,
      w: img.width * s,
      h: img.height * s,
      alt: d.name.trim() ? `Photo of ${clean(d.name)}` : 'Photo',
    });
  }
  const made = codeOf(d, brand);
  /** The blank border is part of the size. */
  function code(x, y, size) {
    if (!made) return rect(x, y, size, size, mix(c.bg, c.ink, 0.12));
    const quiet = c.bg === '#ffffff' ? 0 : 4; // on white card, the space around the code does this job
    const one = size / (made.n + quiet * 2);
    report.code = (one * 25.4) / 72;
    const dark = contrast(brand.bg, '#ffffff') >= 7 ? brand.bg : '#000000';
    if (quiet) ops.push({ type: 'rect', x, y, w: size, h: size, fill: '#ffffff' });
    const rows = [];
    for (let r = 0; r < made.n; r++)
      for (let k = 0; k < made.n; k++) {
        if (!made.dark(r, k)) continue;
        const from = k;
        while (k + 1 < made.n && made.dark(r, k + 1)) k++;
        rows.push([x + (from + quiet) * one, y + (r + quiet) * one, (k - from + 1) * one, one]);
      }
    ops.push({ type: 'code', x, y, w: size, h: size, rows, fill: dark, alt: made.alt });
  }

  /* ---------- groups of words ---------- */
  const who = (w, s, { big = 15.5, creds = true, align } = {}) => {
    const size = big * Math.min(1.1, s ** 0.7);
    const name = [d.name, creds && d.creds]
      .map((t) => clean(tidy(t)))
      .filter(Boolean)
      .join(', ');
    // a name that almost fits on one line gets a little smaller instead of wrapping
    let nameSize = size;
    while (nameSize > size * 0.8 && width(name, nameSize, true) > w) nameSize -= 0.25;
    if (width(name, nameSize, true) > w) nameSize = size;
    return [
      words('name', 'name', name, { w, size: nameSize, bold: true, rows: 2, leading: 1.1, tag: 'H1' }),
      creds
        ? words('pronouns', 'pronouns', d.pronouns, { w, size: TEXT * s, gap: 1 })
        : words('credentials', 'creds', [d.creds, d.pronouns].map(clean).filter(Boolean).join('  ·  '), {
            w,
            size: TEXT * s,
            rows: 2,
            gap: 2,
          }),
      words('job title', 'title', d.title, { w, size: TEXT * s, bold: true, rows: 2, gap: 3 * s }),
      words('department', 'team', d.team, { w, size: TEXT * s, rows: 2, gap: 0.5 }),
    ].filter(Boolean);
  };
  const both = d.phone.trim() && d.mobile.trim();
  const site = clean(tidy(d.web))
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/$/, '');
  const ROWS = {
    phone: (w, s) =>
      words('phone number', 'phone', `${both ? 'Office ' : ''}${d.phone.trim() && clean(d.phone)}`, {
        w,
        size: TEXT * s,
        rows: 1,
      }),
    mobile: (w, s) =>
      words('mobile number', 'mobile', `${both ? 'Mobile ' : ''}${d.mobile.trim() && clean(d.mobile)}`, {
        w,
        size: TEXT * s,
        rows: 1,
      }),
    email: (w, s) => words('email', 'email', clean(d.email), { w, size: TEXT * s, rows: 2 }),
    web: (w, s) => words('website', 'web', site, { w, size: TEXT * s, rows: 2 }),
    address: (w, s) => {
      // a line that is too long breaks after a comma, which keeps "Suite 300" together
      const size = TEXT * s;
      const text = tidy(d.address)
        .split('\n')
        .map((line) => {
          if (width(line.trim(), size) <= w) return line;
          for (let at = line.lastIndexOf(','); at > 0; at = line.lastIndexOf(',', at - 1))
            if (width(line.slice(0, at + 1).trim(), size) <= w)
              return `${line.slice(0, at + 1)}\n${line.slice(at + 1)}`;
          return line;
        })
        .join('\n');
      return words('address', 'address', text, { w, size, rows: 4, even: 0 });
    },
  };
  const details = (w, s, keys = ['phone', 'mobile', 'email', 'web', 'address']) =>
    keys.map((k) => ROWS[k](w, s));

  /** Tries smaller and smaller sizes until everything fits, then cuts words as a last resort. */
  function solve(build) {
    for (let s = start; ; s -= 0.03) {
      const last = s <= SMALLEST;
      const groups = build(last ? SMALLEST : s, last);
      if (last || (groups.fits && groups.lists.every((l) => l.every((t) => !t.over)))) return groups;
    }
  }
  const real = (list, last) => list.map((t) => t(last)).filter(Boolean);
  /** Drops whole lines from the end when even the smallest size is too tall. */
  function trim(items, room) {
    while (items.length > 1 && heightOf(items) > room) {
      const gone = items.pop();
      report.cut.set(gone.name, gone.field);
    }
    const [only] = items;
    while (items.length === 1 && only.h > room && only.lines.length > 1) {
      only.lines.pop();
      only.h = only.lines.length * only.size * only.leading;
      only.cut = true;
    }
  }

  /** The most common arrangement: the person at the top of a space, and how to reach them at the bottom. */
  function column(x, y, w, h, { top = null, align, keys, options } = {}) {
    const extra = top?.h ? top.h + 7 : 0;
    const found = solve((s, last) => {
      const a = real(who(w, s, options), last);
      const b = real(details(w, s, keys), last);
      const gap = a.length && b.length ? 7 : 0;
      return { lists: [a, b], fits: extra + heightOf(a) + gap + heightOf(b) <= h, gap };
    });
    const [a, b] = found.lists;
    if (!found.fits) {
      trim(b, h - extra - heightOf(a) - found.gap);
      trim(a, h - extra - heightOf(b) - found.gap);
    }
    if (top?.h) top.draw(align === 'center' ? x + (w - top.w) / 2 : x, y);
    place(a, x, y + extra, w, c, align);
    place(b, x, y + h - heightOf(b), w, c, align);
    return { a, b };
  }

  /* ---------- the sides ---------- */
  const inner = { x: EDGE, y: EDGE, w: W - EDGE * 2, h: H - EDGE * 2 };
  rect(-bleed, -bleed, W + bleed * 2, H + bleed * 2, c.bg);

  const FRONT = {
    columns() {
      if (tall) {
        rect(-bleed, -bleed, W + bleed * 2, bleed + 5, c.accent);
        return column(inner.x, inner.y + 3, inner.w, inner.h - 3, { top: mark(inner.w, 40) });
      }
      const logo = mark(inner.w * 0.36, 40, { size: 9, rows: 3 });
      const left = inner.w - (logo.w ? logo.w + 12 : 0);
      const cols = [inner.w * 0.46, inner.w * 0.5];
      const keys = [
        ['address', 'web'],
        ['phone', 'mobile', 'email'],
      ];
      if (!d.address.trim()) keys.splice(0, 2, ['web'], ['phone', 'mobile', 'email']);
      if (!d.address.trim() && !d.web.trim()) keys.splice(0, 2, ['phone', 'mobile'], ['email']);
      const rule = 11;
      const found = solve((s, last) => {
        const a = real(who(left, s), last);
        const b = keys.map((k, i) => real(details(cols[i], s, k), last));
        const low = Math.max(...b.map(heightOf));
        return { lists: [a, ...b], low, fits: Math.max(heightOf(a), logo.h) + rule + 7 + low <= inner.h };
      });
      const [a, ...b] = found.lists;
      let { low } = found;
      if (!found.fits) {
        trim(a, inner.h - low - rule - 7);
        b.forEach((l) => trim(l, inner.h - heightOf(a) - rule - 7));
        low = Math.max(...b.map(heightOf));
      }
      place(a, inner.x, inner.y, left, c);
      logo.draw(inner.x + inner.w - logo.w, inner.y + 2);
      const top = inner.y + inner.h - low;
      if (low) rect(inner.x, top - rule, inner.w, 1.5, c.accent);
      place(b[0], inner.x, top, cols[0], c);
      place(b[1], inner.x + inner.w - cols[1], top, cols[1], c);
    },
    panel() {
      if (tall) {
        const h = H * 0.34;
        rect(-bleed, -bleed, W + bleed * 2, h + bleed, other.bg);
        pattern(d.pattern, W * 0.56, -bleed, W * 0.44 + bleed, h + bleed, other);
        const logo = mark(d.pattern === 'none' ? inner.w : W * 0.56 - EDGE - 6, h - EDGE * 2 + 6, {
          size: 12,
          rows: 4,
        });
        logo.draw(inner.x, (h - logo.h) / 2, other);
        return column(inner.x, h + 11, inner.w, H - EDGE - h - 11);
      }
      const w = W * 0.36;
      rect(-bleed, -bleed, w + bleed, H + bleed * 2, other.bg);
      const half = d.pattern === 'none' ? H : H * 0.56;
      pattern(d.pattern, -bleed, half, w + bleed, H - half + bleed, other);
      const logo = mark(w - EDGE - 9, half - EDGE - 6, { size: 12, rows: 4 });
      logo.draw(EDGE, d.pattern === 'none' ? (H - logo.h) / 2 : EDGE, other);
      column(w + 13, inner.y, W - w - 13 - EDGE, inner.h);
    },
    band() {
      const logo = mark(tall ? inner.w : inner.w * 0.34, tall ? 32 : 40, { size: 9, rows: 3 });
      const left = tall ? inner.w : inner.w - (logo.w ? logo.w + 12 : 0);
      const above = tall && logo.h ? logo.h + 7 : 0;
      const col = (inner.w - 12) / 2;
      const split = tall
        ? [['phone', 'mobile', 'email', 'web', 'address']]
        : [
            ['phone', 'mobile', 'email'],
            ['web', 'address'],
          ];
      const found = solve((s, last) => {
        const a = real(who(left, s), last);
        const b = split.map((k) => real(details(tall ? inner.w : col, s, k), last));
        const low = Math.max(...b.map(heightOf));
        return {
          lists: [a, ...b],
          low,
          fits: above + Math.max(heightOf(a), tall ? 0 : logo.h) + 10 + 9 + low <= inner.h,
        };
      });
      const [a, ...b] = found.lists;
      if (!found.fits) {
        b.forEach((l) => trim(l, inner.h - 19 - above - heightOf(a)));
        trim(a, inner.h - 19 - above - Math.max(...b.map(heightOf)));
      }
      const low = Math.max(...b.map(heightOf));
      const top = H - EDGE - low - 9;
      if (tall) logo.draw(inner.x, inner.y);
      // centers the person in the space above the band
      const y = inner.y + above;
      place(a, inner.x, y + (tall ? 0 : Math.max(0, (top - 10 - y - heightOf(a)) / 2.4)), left, c);
      if (!tall) logo.draw(inner.x + inner.w - logo.w, inner.y + 1);
      rect(-bleed, top, W + bleed * 2, H - top + bleed, other.bg);
      b.forEach((l, i) =>
        place(l, inner.x + i * (col + 12), top + 9, tall ? inner.w : col, { ...other, label: other.ink }),
      );
    },
    big() {
      const logo = mark(inner.w, 18, { size: 8.5, rows: 2 });
      const col = (inner.w - 12) / 2;
      const split = tall
        ? [['phone', 'mobile', 'email', 'web', 'address']]
        : [
            ['phone', 'mobile', 'email'],
            ['web', 'address'],
          ];
      const name = clean(tidy(d.name));
      const above = logo.h ? logo.h + 5 : 0;
      const found = solve((s, last) => {
        const b = split.map((k) => real(details(tall ? inner.w : col, s, k), last));
        const low = Math.max(...b.map(heightOf));
        const rest = real(who(inner.w, s, { creds: false }).slice(1), last);
        const room = inner.h - above - low - heightOf(rest) - 12;
        // the largest size at which the name fits
        let title = null;
        for (let size = 38; size >= 15.5; size -= 0.5) {
          title = words('name', 'name', name, {
            w: inner.w,
            size,
            bold: true,
            rows: tall ? 3 : 2,
            leading: 1.02,
            tag: 'H1',
          })(last && size < 16);
          if (!title || (!title.over && title.h <= room)) break;
        }
        const a = [title, ...rest].filter(Boolean);
        return { lists: [a, ...b], low, fits: above + heightOf(a) + 9 + low <= inner.h };
      });
      const [a, ...b] = found.lists;
      if (!found.fits) {
        b.forEach((l) => trim(l, inner.h - 9 - above - heightOf(a)));
        trim(a, inner.h - 9 - above - Math.max(...b.map(heightOf)));
      }
      logo.draw(inner.x, inner.y);
      place(a, inner.x, inner.y + above, inner.w, c);
      const top = inner.y + inner.h - Math.max(...b.map(heightOf));
      b.forEach((l, i) => place(l, inner.x + i * (col + 12), top, tall ? inner.w : col, c));
    },
    center() {
      const join = (...keys) =>
        keys
          .filter((k) => d[k].trim())
          .map(
            (k) =>
              `${both ? ({ phone: 'Office ', mobile: 'Mobile ' }[k] ?? '') : ''}${k === 'web' ? site : clean(tidy(d[k]))}`,
          )
          .join('  ·  ');
      const rows = (s) =>
        tall
          ? details(inner.w, s)
          : [
              words('phone number', 'phone', join('phone', 'mobile'), { w: inner.w, size: TEXT * s }),
              words('email', 'email', join('email', 'web'), { w: inner.w, size: TEXT * s, rows: 2 }),
              words('address', 'address', d.address.replace(/\s*\n\s*/g, ', ').replace(/,,/g, ','), {
                w: inner.w,
                size: TEXT * s,
                rows: 2,
              }),
            ];
      const logo = mark(inner.w * 0.8, tall ? 48 : 30, { size: 9, align: 'center' });
      const extra = logo.h ? logo.h + 8 : 0;
      const found = solve((s, last) => {
        const a = real(who(inner.w, s), last);
        const b = real(rows(s), last);
        return { lists: [a, b], fits: extra + heightOf(a) + 9 + heightOf(b) <= inner.h };
      });
      const [a, b] = found.lists;
      if (!found.fits) {
        trim(b, inner.h - extra - heightOf(a) - 9);
        trim(a, inner.h - extra - heightOf(b) - 9);
      }
      const low = inner.y + inner.h - heightOf(b);
      logo.draw(inner.x + (inner.w - logo.w) / 2, inner.y);
      const y = inner.y + extra;
      place(a, inner.x, y + Math.max(0, (low - 9 - y - heightOf(a)) / 2), inner.w, c, 'center');
      place(b, inner.x, low, inner.w, c, 'center');
    },
    header() {
      const h = tall ? H * 0.22 : H * 0.3;
      const logo = mark(inner.w, h - 19, { size: 12, rows: tall ? 3 : 2 });
      rect(-bleed, -bleed, W + bleed * 2, h + bleed, other.bg);
      rect(-bleed, h - 0.5, W + bleed * 2, 3.5, brand.accent);
      logo.draw(inner.x, Math.max(9.5, (h - logo.h) / 2), other);
      const y = h + 13;
      const room = H - EDGE - y;
      if (tall) return column(inner.x, y, inner.w, room);
      const cols = [inner.w * 0.47, inner.w * 0.49];
      const found = solve((s, last) => {
        const a = real(who(cols[0], s, { big: 14 }), last);
        const b = real(details(cols[1], s), last);
        return { lists: [a, b], fits: Math.max(heightOf(a), heightOf(b)) <= room };
      });
      found.lists.forEach((l) => trim(l, room));
      place(found.lists[0], inner.x, y, cols[0], c);
      place(found.lists[1], inner.x + inner.w - cols[1], y, cols[1], c);
    },
    photo() {
      if (tall) {
        const h = H * 0.38;
        photo(-bleed, -bleed, W + bleed * 2, h + bleed);
        return column(inner.x, h + 10, inner.w, H - EDGE - h - 10, {
          top: mark(inner.w, 18, { size: 8.5, rows: 2 }),
        });
      }
      const w = W * 0.36;
      const left = W - w - 12 - EDGE;
      column(inner.x, inner.y, left, inner.h, { top: mark(left, 20, { size: 8.5, rows: 2 }) });
      photo(W - w, -bleed, w + bleed, H + bleed * 2);
    },
    code() {
      if (tall) {
        const size = Math.min(inner.w, H * 0.34);
        column(inner.x, inner.y, inner.w, inner.h - size - 10, {
          top: mark(inner.w, 20, { size: 8.5, rows: 2 }),
        });
        return code(inner.x, inner.y + inner.h - size, size);
      }
      const size = Math.min(inner.h * 0.82, W * 0.37);
      const left = inner.w - size - 12;
      column(inner.x, inner.y, left, inner.h, { top: mark(left, 20, { size: 8.5, rows: 2 }) });
      code(W - EDGE - size, (H - size) / 2, size);
    },
  };

  /** A heading and some words, as large as they fit. */
  function message(x, y, w, h, { big = 15, size = TEXT + 1, middle = false, low = null } = {}) {
    const room = h - (low?.h ? low.h + 8 : 0);
    const found = solve((s, last) => {
      const a = real(
        [
          words('heading', 'headline', d.headline, {
            w,
            size: big * s ** 0.8,
            bold: true,
            rows: 4,
            leading: 1.14,
            tag: 'H2',
          }),
          words('message', 'message', d.message, { w, size: size * s, rows: 12, leading: 1.34, gap: 5 }),
        ],
        last,
      );
      return { lists: [a], fits: heightOf(a) <= room };
    });
    const [a] = found.lists;
    if (!found.fits) trim(a, room);
    place(a, x, middle ? y + (room - heightOf(a)) / 2 : y, w, c);
    low?.draw(x, y + h - low.h);
    return heightOf(a);
  }
  const VISIT = { en: ['Name', 'Date', 'Time', 'With'], es: ['Nombre', 'Fecha', 'Hora', 'Con'] };
  const BACK = {
    none() {},
    brand() {
      const plain = d.pattern === 'none';
      // on a wide card, hills look best across the whole width. The rest fill the right side.
      const low = tall || d.pattern === 'hills';
      const share = plain ? 0 : tall ? 0.46 : low ? 0.42 : 0.46;
      if (low) pattern(d.pattern, -bleed, H * (1 - share), W + bleed * 2, H * share + bleed, c);
      else pattern(d.pattern, W * (1 - share), -bleed, W * share + bleed, H + bleed * 2, c);
      const w = low ? inner.w : W * (1 - share) - EDGE - (plain ? EDGE : 12);
      const h = (low ? H * (1 - share) : H) - EDGE - (low && !plain ? 2 : EDGE);
      const web = ROWS.web(w, 1)(true);
      const logo = mark(w, Math.min(h - (web ? web.h + 6 : 0), 80), {
        size: 19,
        rows: 4,
        align: plain ? 'center' : 'start',
      });
      const all = logo.h + (web ? web.h + 6 : 0);
      const y = EDGE + (h - all) / 2;
      logo.draw(plain ? EDGE + (w - logo.w) / 2 : EDGE, y);
      if (web) text(web, EDGE, y + logo.h + 6, w, c.label, plain ? 'center' : 'start');
    },
    code() {
      const size = tall ? Math.min(inner.w, H * 0.5) : Math.min(inner.h, W * 0.5);
      if (tall) {
        code((W - size) / 2, inner.y, size);
        const y = inner.y + size + 9;
        return message(inner.x, y, inner.w, H - EDGE - y, {
          big: 12,
          low: mark(inner.w, 20, { size: 8.5, rows: 2 }),
        });
      }
      code(inner.x, (H - size) / 2, size);
      const x = inner.x + size + 13;
      message(x, inner.y, W - EDGE - x, inner.h, {
        big: 13,
        low: mark(W - EDGE - x, 30, { size: 8.5, rows: 2 }),
      });
    },
    message() {
      message(inner.x, inner.y, inner.w, inner.h, { low: mark(inner.w, 22, { size: 8.5, rows: 2 }) });
    },
    visit() {
      const labels = VISIT[d.backLang] ?? VISIT.en;
      const as = VISIT[d.backLang] ? d.backLang : 'en';
      const title = words('heading', 'headline', d.headline, {
        w: inner.w,
        size: 12,
        bold: true,
        rows: 2,
        leading: 1.15,
        tag: 'H2',
      })(true);
      const note = words('message', 'message', d.message, { w: inner.w, size: TEXT, rows: tall ? 4 : 2 })(
        true,
      );
      let y = inner.y;
      if (title) {
        text(title, inner.x, y, inner.w, c.ink);
        y += title.h + 2;
      }
      const end = inner.y + inner.h - (note ? note.h + 9 : 0);
      const lines = tall ? [[0], [1], [2], [3]] : [[0], [1, 2], [3]];
      const step = Math.min(34, (end - y) / lines.length);
      lines.forEach((cells, r) => {
        const w = (inner.w - (cells.length - 1) * 10) / cells.length;
        cells.forEach((k, i) => {
          const x = inner.x + i * (w + 10);
          const base = y + step * (r + 1) - 1;
          const t = words('appointment line', 'back', labels[k], { w, size: TEXT, bold: true })(true);
          text(t, x, base - t.h, w, c.ink, 'start', as);
          const from = x + t.lines[0].w + 5;
          rect(from, base - 2, x + w - from, 0.75, c.ink);
        });
      });
      if (note) text(note, inner.x, inner.y + inner.h - note.h, inner.w, c.ink);
    },
  };
  if (side === 'back') (BACK[d.back] ?? BACK.brand)();
  else FRONT[layout.id]();

  // what a person hears instead of seeing the side
  const reading = ops
    .flatMap((o) => (o.type === 'text' ? o.lines.map((l) => l.t).join(' ') : (o.alt ?? [])))
    .map((s) => (/[.!?…]$/.test(s) ? s : `${s}.`))
    .join(' ');
  return {
    w: W,
    h: H,
    bleed,
    ops,
    reading,
    report: { ...report, cut: [...report.cut], foreign: [...report.foreign].filter((ch) => ch.trim()) },
  };
}

/** Both sides, with one report. The second is null when the back is blank. */
export function layCard(d, brand, assets, kit) {
  const front = lay(d, brand, 'front', assets, kit);
  const back = d.back === 'none' ? null : lay(d, brand, 'back', assets, kit);
  const all = [front, back].filter(Boolean).map((s) => s.report);
  const least = (k) => Math.min(...all.map((r) => r[k] || 99e9));
  const odd = [...new Set(all.flatMap((r) => r.foreign))];
  return {
    front,
    back,
    report: {
      cut: [...new Map(all.flatMap((r) => r.cut))],
      small: least('small'),
      code: least('code') < 99e9 ? least('code') : 0,
      photo: least('photo') < 99e9 ? least('photo') : 0,
      logo: least('logo') < 99e9 ? least('logo') : 0,
      foreign: odd.length ? `“${odd.slice(0, 6).join('')}${odd.length > 6 ? '…' : ''}”` : '',
    },
  };
}
