// Connects the pictures in a design to the PDF writer.
import { pictureOf } from './canvas.js';
import { makePdf, pdfImage } from './pdf.js';

const ready = new WeakMap();
/** A picture is turned into PDF data once, however many cards use it. */
const pdfReady = (img, photo) => {
  if (!ready.has(img)) {
    const canvas = Object.assign(document.createElement('canvas'), {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    });
    canvas.getContext('2d').drawImage(img, 0, 0);
    ready.set(img, pdfImage(canvas, photo));
  }
  return ready.get(img);
};

export async function exportPdf(pages, { art, ...options }) {
  const lines = new Map();
  return makePdf(pages, {
    ...options,
    images: {
      logo: art.logo && (await pdfReady(art.logo, false)),
      photo: art.photo && (await pdfReady(art.photo, true)),
    },
    async picture(line, size, bold, color) {
      if (!lines.has(line)) {
        const { canvas, ...box } = pictureOf(line, size, bold, color);
        lines.set(line, { ...box, image: await pdfImage(canvas) });
      }
      return lines.get(line);
    },
  });
}
