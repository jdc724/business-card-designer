// Reads a TrueType font: which letters it has, how wide they are and how pairs fit together.
// The preview and the PDF both place letters with these numbers, so they always match.
export function readFont(buffer, name) {
  const v = new DataView(buffer);
  const tables = {};
  for (let i = 0; i < v.getUint16(4); i++) {
    const o = 12 + i * 16;
    tables[String.fromCharCode(...new Uint8Array(buffer, o, 4))] = v.getUint32(o + 8);
  }
  const em = v.getUint16(tables.head + 18);
  const count = v.getUint16(tables.hhea + 34);
  const advance = (g) => v.getUint16(tables.hmtx + 4 * Math.min(g, count - 1)) / em;

  const cmap = new Map();
  let sub = 0;
  for (let i = 0; i < v.getUint16(tables.cmap + 2); i++) {
    const at = tables.cmap + v.getUint32(tables.cmap + 8 + i * 8);
    if (v.getUint16(at) === 4) sub = at;
  }
  const segs = v.getUint16(sub + 6) / 2;
  for (let i = 0; i < segs; i++) {
    const end = v.getUint16(sub + 14 + i * 2);
    const start = v.getUint16(sub + 16 + segs * 2 + i * 2);
    const delta = v.getUint16(sub + 16 + segs * 4 + i * 2);
    const at = sub + 16 + segs * 6 + i * 2;
    const range = v.getUint16(at);
    for (let c = start; c <= end && c < 0xffff; c++) {
      let g = range ? v.getUint16(at + range + (c - start) * 2) : c;
      if (g || !range) g = (g + delta) & 0xffff;
      if (g) cmap.set(c, g);
    }
  }
  const pairs = new Map();
  if (tables.kern) {
    const at = tables.kern + 4;
    for (let i = 0, n = v.getUint16(at + 6); i < n; i++) {
      const o = at + 14 + i * 6;
      pairs.set(v.getUint32(o), v.getInt16(o + 4) / em);
    }
  }
  const box = [0, 2, 4, 6].map((o) => (v.getInt16(tables.head + 36 + o) * 1000) / em);
  const metric = (table, o) => (v.getInt16(tables[table] + o) * 1000) / em;
  const font = {
    name,
    bytes: new Uint8Array(buffer),
    advance,
    cmap,
    box,
    up: metric('hhea', 4),
    down: metric('hhea', 6),
    cap: metric('OS/2', 88),
  };
  font.has = (text) => [...text].every((c) => cmap.has(c.codePointAt(0)));
  /** Where each letter starts, and the width of the whole text, for a size of 1. */
  font.place = (text, tracking = 0) => {
    const glyphs = [];
    let x = 0;
    let before = 0;
    for (const ch of text) {
      const g = cmap.get(ch.codePointAt(0)) ?? 0;
      if (before) x += (pairs.get(before * 65536 + g) ?? 0) + tracking;
      glyphs.push({ ch, g, x });
      x += advance(g);
      before = g;
    }
    return { glyphs, w: x };
  };
  return font;
}
