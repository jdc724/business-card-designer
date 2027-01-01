// Reads a pasted or saved spreadsheet, and packs files into a zip. Nothing here touches the page.
import { COLUMNS } from './data.js';

/** Reads comma or tab separated text, with quoted cells. Returns rows of cells. */
export function readTable(text) {
  text = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const first = text.split('\n', 1)[0];
  const mark = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === mark || c === '\n') {
      rows.at(-1).push(cell.trim());
      cell = '';
      if (c === '\n') rows.push([]);
    } else cell += c;
  }
  rows.at(-1).push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}

const ALSO = {
  name: ['full name', 'staff name', 'employee'],
  creds: ['credentials', 'degrees', 'licenses'],
  pronouns: ['pronoun'],
  title: ['job title', 'position', 'role'],
  team: ['department', 'program', 'department or program', 'division', 'unit'],
  phone: ['office', 'office phone', 'work phone', 'telephone', 'phone number'],
  mobile: ['cell', 'cell phone', 'mobile phone'],
  email: ['email address', 'e mail'],
  web: ['website', 'url', 'web address'],
  address: ['office address', 'location', 'street address'],
};
/** Turns pasted text into people. The first row holds the column names. */
export function readPeople(text) {
  const rows = readTable(text);
  if (!rows.length) return { people: [], ignored: [] };
  const known = (h) => {
    const k = h.toLowerCase().replace(/[_-]+/g, ' ').trim();
    return COLUMNS.find((c) => c === k || ALSO[c].includes(k));
  };
  const heads = rows[0].map(known);
  const split = ['first name', 'last name'].map((n) =>
    rows[0].findIndex((h) => h.toLowerCase().trim() === n),
  );
  const parts = split.every((i) => i >= 0);
  if (!heads.includes('name') && !parts) return { people: [], ignored: [], noName: true };
  const people = rows.slice(1).map((r) => {
    const person = {};
    heads.forEach((h, i) => {
      if (h && r[i]) person[h] = r[i];
    });
    if (parts && !person.name)
      person.name = split
        .map((i) => r[i] ?? '')
        .join(' ')
        .trim();
    return person;
  });
  return { people, ignored: rows[0].filter((h, i) => h && !heads[i] && !(parts && split.includes(i))) };
}

export const toCsv = (rows) =>
  // a leading = + - or @ would run as a formula when the file is opened in a spreadsheet
  `\ufeff${rows
    .map((r) =>
      r
        .map(
          (c) =>
            `"${String(c ?? '')
              .replace(/^(?=[=+\-@\t])/, "'")
              .replace(/"/g, '""')}"`,
        )
        .join(','),
    )
    .join('\r\n')}\r\n`;

/* ---------- zip, without compression because pictures and PDFs are already compressed ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (bytes) => {
  let c = ~0;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};
/** files: [[name, Uint8Array]]. Returns the pieces of a zip file, ready for a Blob. */
export function zip(files, now = new Date()) {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const index = [];
  let at = 0;
  for (const [name, data] of files) {
    const label = new TextEncoder().encode(name);
    const shared = new DataView(new ArrayBuffer(26));
    [
      [0, 20],
      [2, 0x800],
      [4, 0],
      [6, time],
      [8, day],
    ].forEach(([o, v]) => shared.setUint16(o, v, true));
    [
      [10, crc32(data)],
      [14, data.length],
      [18, data.length],
    ].forEach(([o, v]) => shared.setUint32(o, v, true));
    shared.setUint16(22, label.length, true);
    const common = new Uint8Array(shared.buffer);
    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), common, label, data);
    const rest = new DataView(new ArrayBuffer(14));
    rest.setUint32(10, at, true);
    index.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), common, new Uint8Array(rest.buffer), label);
    at += 30 + label.length + data.length;
  }
  const size = index.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return [...parts, ...index, new Uint8Array(end.buffer)];
}
