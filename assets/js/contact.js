// Contact details: saving to a phone, QR code contents, file names and the checks. Nothing here touches the page.
import qrcode from '../vendor/qrcode.js';
import { BACKS, EXAMPLES, LAYOUTS } from './data.js';

export const clean = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const slug = (s, or = 'business-card') =>
  clean(s)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '') || or;

export const isEmail = (s) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(s.trim());
/** "example.org" becomes "https://example.org". Returns null when it isn't a web address. */
export function address(s) {
  const text = clean(s);
  if (!text || /\s/.test(text)) return null;
  if (/^[a-z][a-z\d+.-]*:/i.test(text) && !/^https?:\/\//i.test(text) && !/^[\w.-]+\.[a-z]+:\d/i.test(text))
    return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return /[^.]\.[^.]/.test(url.hostname) ? url.href.replace(/^([^/]+\/\/[^/]+)\/$/, '$1') : null;
  } catch {
    return null;
  }
}
/** Digits for dialing. An extension becomes a pause and then its digits. */
export function dial(s) {
  const [main, ext] = s.split(/(?:,|;|\bext?\.?|\bx)\s*(?=\d+\s*$)/i);
  const number = (/^\s*\+/.test(main) ? '+' : '') + main.replace(/\D/g, '');
  return number && ext ? `${number},${ext.replace(/\D/g, '')}` : number;
}

const TITLES = /^(dr|mr|mrs|ms|mx|prof|rev|hon)\.?$/i;
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;
/** Splits a name for an address book. People can always fix it there, so this keeps to simple cases. */
export function splitName(name) {
  const words = clean(name).split(' ').filter(Boolean);
  const before = words.length > 2 && TITLES.test(words[0]) ? words.shift() : '';
  const after = words.length > 2 && SUFFIX.test(words.at(-1)) ? words.pop() : '';
  const last = words.length > 1 ? words.pop().replace(/,$/, '') : '';
  return { first: words.join(' ').replace(/,$/, ''), last, before, after };
}
const field = (s) =>
  String(s).trim().replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** A contact file. `small` leaves out what a QR code doesn't need, so its squares stay large. */
export function vcard(d, brand, { small = false } = {}) {
  const { first, last, before, after } = splitName(d.name);
  const creds = clean(d.creds);
  const org = brand.name.trim() && brand.name.trim() !== 'Your organization' ? brand.name : '';
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${[last, first, '', before, small ? '' : [after, creds].filter(Boolean).join(', ')].map(field).join(';')}`,
    `FN:${field(small || !creds ? clean(d.name) : `${clean(d.name)}, ${creds}`)}`,
    org && `ORG:${field(org)}${!small && d.team.trim() ? `;${field(clean(d.team))}` : ''}`,
    d.title.trim() && `TITLE:${field(clean(d.title))}`,
    dial(d.phone) && `TEL${small ? '' : ';TYPE=WORK,VOICE'}:${dial(d.phone)}`,
    dial(d.mobile) && `TEL;TYPE=CELL:${dial(d.mobile)}`,
    isEmail(d.email) && `EMAIL:${field(d.email)}`,
    address(d.web) && `URL:${address(d.web)}`,
    !small && d.address.trim() && `ADR;TYPE=WORK:;;${field(d.address)};;;;`,
    'END:VCARD',
  ].filter(Boolean);
  if (small) return lines.join('\r\n');
  // long lines are folded at 75 bytes, without cutting a letter in half
  const size = (s) => new TextEncoder().encode(s).length;
  return `${lines
    .map((line) => {
      const out = [''];
      for (const c of line) {
        if (size(out.at(-1) + c) > 75) out.push(' ');
        out[out.length - 1] += c;
      }
      return out.join('\r\n');
    })
    .join('\r\n')}\r\n`;
}

/* ---------- QR codes ---------- */
qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];
const WORDS = {
  contact: (d) => `QR code that saves contact details${d.name.trim() ? ` for ${clean(d.name)}` : ''}`,
  web: (d) => `QR code that opens ${clean(d.web)}`,
  link: (d) => `QR code that opens ${clean(d.link)}`,
};
export const usesCode = (d) =>
  Boolean(LAYOUTS.find((l) => l.id === d.layout)?.code || BACKS.find((b) => b.id === d.back)?.code);
/** Returns { n, dark(row, column), alt, text }, or null when there is nothing to put in the code. */
export function codeOf(d, brand) {
  const text = d.code === 'contact' ? d.name.trim() && vcard(d, brand, { small: true }) : address(d[d.code]);
  if (!text) return null;
  for (const level of ['M', 'L'])
    try {
      const q = qrcode(0, level);
      q.addData(text, 'Byte');
      q.make();
      return { n: q.getModuleCount(), dark: (r, c) => q.isDark(r, c), alt: WORDS[d.code](d), text };
    } catch {}
  return null; // too long for any code
}

/* ---------- checks ---------- */
const sampleName = (n) => !n.trim() || n.trim() === 'Your organization';
/**
 * What to fix before printing. Each check is { level, text, field }.
 * report comes from drawing both sides: { cut, small, code, photo, logo, foreign }.
 */
export function check(d, brand, report) {
  const out = [];
  const add = (level, text, where) => out.push({ level, text, field: where });
  const layout = LAYOUTS.find((l) => l.id === d.layout) ?? LAYOUTS[0];
  if (!d.name.trim()) add('fix', 'Add a name.', 'name');
  if (sampleName(brand.name) && !brand.logo)
    add('fix', 'Replace “Your organization” with your own name.', 'brand');
  if (![d.phone, d.mobile, d.email, d.web].some((s) => s.trim()))
    add('fix', 'Add a phone number, email or website.', 'phone');
  const same = EXAMPLES.find(([, e]) => e.email === d.email.trim());
  if (same && !sampleName(brand.name)) add('fix', 'This email is from an example. Use a real one.', 'email');
  if (d.email.trim() && !isEmail(d.email)) add('fix', 'Check the email address.', 'email');
  if (d.web.trim() && !address(d.web)) add('fix', 'Check the website address.', 'web');
  for (const f of ['phone', 'mobile'])
    if (d[f].trim() && dial(d[f]).replace(/\D/g, '').length < 7)
      add('fix', `The ${f} number looks too short.`, f);
  for (const [name, where] of report.cut)
    add('fix', `The ${name} doesn’t fit. Shorten it, or use another layout.`, where);
  if (!report.cut.length && report.small < 7)
    add(
      'fix',
      `Some words shrank to ${report.small.toFixed(1)} point, which is hard to read. Remove a line or use another layout.`,
      d.address.trim() ? 'address' : 'title',
    );
  else if (report.small < 8 && !report.cut.length)
    add(
      'tip',
      `The smallest words are ${report.small.toFixed(1)} point. Fewer details would make them larger.`,
    );
  if (layout.photo && !d.photo) add('fix', 'Add a photo, or use another layout.', 'photo');
  if (report.photo && report.photo < 200)
    add('fix', `The photo is only ${Math.round(report.photo)} dots per inch. Use a larger one.`, 'photo');
  else if (report.photo && report.photo < 300)
    add('tip', `The photo is ${Math.round(report.photo)} dots per inch. Printers suggest 300.`, 'photo');
  if (report.logo && report.logo < 300)
    add(
      report.logo < 200 ? 'fix' : 'tip',
      `The logo is ${Math.round(report.logo)} dots per inch. Use a larger file, or an SVG.`,
      'brand',
    );
  if (usesCode(d)) {
    if (!report.code)
      add(
        'fix',
        d.code === 'contact'
          ? d.name.trim()
            ? 'There are too many details for a QR code. Link to a web page instead.'
            : 'Add a name to make the QR code.'
          : 'Add a web address for the QR code.',
        d.code === 'contact' ? 'code' : d.code,
      );
    else if (report.code < 0.33)
      add(
        'fix',
        `The squares in the QR code are ${report.code.toFixed(2)} mm, which some phones can’t scan. Put less in it, or link to a web page.`,
        'code',
      );
    else add('tip', 'Print a test card and scan the QR code before you order.');
  }
  if (d.back === 'visit' && d.backScheme !== 'light')
    add('tip', 'Most pens don’t show up well on color. Use a white back for appointments.', 'back');
  if (d.back === 'message' && !d.headline.trim() && !d.message.trim())
    add('fix', 'Write a message for the back, or choose another back.', 'headline');
  if (report.foreign)
    add(
      'tip',
      `This font doesn’t have ${report.foreign}. Those lines print as sharp pictures in your computer’s own font.`,
    );
  return out.sort((a, b) => (a.level === 'tip') - (b.level === 'tip'));
}
