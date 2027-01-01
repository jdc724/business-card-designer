// Draws the steps from card.js on a canvas, and turns words the fonts can't show into pictures for the PDF.
import { FONTS } from './data.js';
import { readFont } from './font.js';

const SYSTEM = 'system-ui, "Noto Sans", sans-serif';
const loaded = new Map();
/** Loads both weights of a font once. */
export function loadFont(id) {
  const [file] = FONTS[id] ?? FONTS.public;
  if (!loaded.has(file))
    loaded.set(
      file,
      Promise.all(
        ['Regular', 'Bold'].map(async (weight) => {
          const url = new URL(`../fonts/${file}-${weight}.ttf`, import.meta.url);
          const res = await fetch(url);
          if (!res.ok) throw new Error('A font could not be loaded. Check your connection and try again.');
          const data = await res.arrayBuffer();
          const face = new FontFace(`Card ${file}`, data.slice(0), {
            weight: weight === 'Bold' ? '700' : '400',
          });
          document.fonts.add(await face.load());
          return readFont(data, `${file}-${weight}`);
        }),
      )
        .then(([r, b]) => ({ r, b, family: `Card ${file}` }))
        .catch((error) => {
          loaded.delete(file);
          throw error;
        }),
    );
  return loaded.get(file);
}

const ruler = document.createElement('canvas').getContext('2d');
const foreignFont = (size, bold) => `${bold ? 700 : 400} ${size}px ${SYSTEM}`;
/** What card.js needs to measure words. */
export const kitOf = (fonts) => ({
  fonts,
  foreign(text, bold) {
    ruler.font = foreignFont(100, bold);
    return ruler.measureText(text).width / 100;
  },
});
const isRtl = (t) => /[\u0590-\u08ff\ufb1d-\ufefc]/.test(t);
function writeForeign(ctx, line, size, bold, x, y) {
  ctx.font = foreignFont(size, bold);
  ctx.textAlign = 'left';
  ctx.direction = isRtl(line.t) ? 'rtl' : 'ltr';
  ctx.fillText(line.t, x, y);
}
/** One line as a picture at 1,200 dots per inch, with the space it covers in points. */
export function pictureOf(line, size, bold, color) {
  const k = 1200 / 72;
  const [up, down, side] = [size * 1.3, size * 0.6, size * 0.2];
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.ceil((line.w + side * 2) * k),
    height: Math.ceil((up + down) * k),
  });
  const ctx = canvas.getContext('2d');
  ctx.scale(k, k);
  ctx.fillStyle = color;
  writeForeign(ctx, line, size, bold, side, up);
  return { canvas, x: line.x - side, y: line.y - up, w: canvas.width / k, h: canvas.height / k };
}

function trace(ctx, path) {
  ctx.beginPath();
  for (const [step, ...n] of path)
    if (step === 'M') ctx.moveTo(...n);
    else if (step === 'L') ctx.lineTo(...n);
    else if (step === 'C') ctx.bezierCurveTo(...n);
    else ctx.closePath();
}
function step(ctx, o, { fonts, images }) {
  ctx.fillStyle = o.fill ?? o.color ?? '#000000';
  if (o.type === 'rect') {
    if (!o.r) return ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.beginPath();
    ctx.roundRect(o.x, o.y, o.w, o.h, o.r);
    ctx.fill();
  }
  if (o.type === 'path') {
    trace(ctx, o.path);
    if (o.stroke) {
      ctx.strokeStyle = o.stroke;
      ctx.lineWidth = o.line;
      ctx.stroke();
    } else ctx.fill();
  }
  if (o.type === 'clip' || o.type === 'image') {
    const box = o.type === 'clip' ? o : o.clip;
    ctx.save();
    if (box) {
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();
    }
    if (o.type === 'clip') for (const inside of o.ops) step(ctx, inside, { fonts, images });
    else ctx.drawImage(images[o.key], o.x, o.y, o.w, o.h);
    ctx.restore();
  }
  // a hair of overlap hides the seams that screens show between rows
  if (o.type === 'code') for (const [x, y, w, h] of o.rows) ctx.fillRect(x, y, w, h * 1.03);
  if (o.type === 'text')
    for (const line of o.lines) {
      if (o.foreign) {
        writeForeign(ctx, line, o.size, o.bold, line.x, line.y);
        continue;
      }
      ctx.font = `${o.bold ? 700 : 400} ${o.size}px "${fonts.family}"`;
      ctx.textAlign = 'left';
      ctx.direction = 'ltr';
      for (const { ch, x } of fonts[o.bold ? 'b' : 'r'].place(line.t).glyphs)
        ctx.fillText(ch, line.x + x * o.size, line.y);
    }
}
/** Draws a side to fill a canvas. With `bleed`, the canvas shows the part that gets trimmed off too. */
export function paint(canvas, side, { fonts, images, bleed = false, guides = false }) {
  const extra = bleed ? side.bleed : 0;
  const k = canvas.width / (side.w + extra * 2);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(k, 0, 0, k, extra * k, extra * k);
  ctx.imageSmoothingQuality = 'high';
  for (const o of side.ops) step(ctx, o, { fonts, images });
  if (guides) {
    ctx.lineWidth = 1.2 / Math.max(1, k / 2);
    for (const [inset, color] of [
      [0, '#d1006c'],
      [9, '#0067c5'],
    ]) {
      for (const [dash, stroke] of [
        [[], '#ffffff'],
        [[4, 3], color],
      ]) {
        ctx.setLineDash(dash);
        ctx.strokeStyle = stroke;
        ctx.strokeRect(inset, inset, side.w - inset * 2, side.h - inset * 2);
      }
    }
    ctx.setLineDash([]);
  }
}
export function canvasFor(side, width, options) {
  const extra = options.bleed ? side.bleed * 2 : 0;
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(width),
    height: Math.round((width * (side.h + extra)) / (side.w + extra)),
  });
  paint(canvas, side, options);
  return canvas;
}
