// Plans the pages of a PDF: one card to a page for a print shop, or many on a sheet for your own printer.
// A plan is a list of pages. Each places card sides with a matrix that maps card points to page points.
import { PAPERS } from './data.js';

const SLUG = 24; // room around the bleed for cut marks
const MARK = 14;

/** cards: [{ front, back, name }]. Every side gets its own page, with bleed. */
export function shopPages(cards, { marks = false } = {}) {
  return cards.flatMap((card) =>
    ['front', 'back']
      .filter((k) => card[k])
      .map((k) => {
        const { w, h, bleed } = card[k];
        const at = bleed + (marks ? SLUG : 0);
        const [W, H] = [w + at * 2, h + at * 2];
        const lines = [];
        if (marks)
          for (const x of [at, at + w])
            for (const [y, s] of [
              [at - bleed - 4, -1],
              [at + h + bleed + 4, 1],
            ])
              lines.push([x, y, x, y + MARK * s]);
        if (marks)
          for (const y of [at, at + h])
            for (const [x, s] of [
              [at - bleed - 4, -1],
              [at + w + bleed + 4, 1],
            ])
              lines.push([x, y, x + MARK * s, y]);
        return {
          w: W,
          h: H,
          trim: [at, at, at + w, at + h],
          bleed: [at - bleed, at - bleed, at + w + bleed, at + h + bleed],
          places: [{ card, side: k, at: [1, 0, 0, -1, at, at + h], clip: null, tagged: true }],
          lines,
        };
      }),
  );
}

/** How a card size fits on a sheet. Tall cards are turned on their side, so they fit the same card stock. */
export function grid(side, paper) {
  const { w: W, h: H } = PAPERS[paper] ?? PAPERS.letter;
  const turned = side.h > side.w;
  const [w, h] = turned ? [side.h, side.w] : [side.w, side.h];
  const cols = Math.floor((W - 18) / w);
  const rows = Math.floor((H - 18) / h);
  return { W, H, w, h, turned, cols, rows, each: cols * rows, x: (W - cols * w) / 2, y: (H - rows * h) / 2 };
}

/**
 * Fills sheets of paper. Backs are in mirror order, to line up when the paper flips on its long edge.
 * `copies` is how many of each card. 0 fills one sheet for each card.
 */
export function sheetPages(cards, { paper = 'letter', copies = 0, marks = true } = {}) {
  const g = grid(cards[0].front, paper);
  const all = cards.flatMap((card) => Array(copies || g.each).fill(card));
  const pages = [];
  const lines = [];
  if (marks) {
    const [right, top] = [g.x + g.cols * g.w, g.y + g.rows * g.h];
    // marks start past the color when the paper has room for them
    const reach = (room) => (room > 30 ? [11, 11 + MARK] : [3, Math.min(3 + MARK, room - 5)]);
    const [fromX, toX] = reach(g.x);
    const [fromY, toY] = reach(g.y);
    for (let i = 0; i <= g.cols; i++) {
      const x = g.x + i * g.w;
      if (toY > fromY) lines.push([x, g.y - fromY, x, g.y - toY], [x, top + fromY, x, top + toY]);
    }
    for (let i = 0; i <= g.rows; i++) {
      const y = g.y + i * g.h;
      if (toX > fromX) lines.push([g.x - fromX, y, g.x - toX, y], [right + fromX, y, right + toX, y]);
    }
  }
  const backs = cards.some((c) => c.back);
  for (let i = 0; i < all.length; i += g.each) {
    const here = all.slice(i, i + g.each);
    for (const side of backs ? ['front', 'back'] : ['front']) {
      const seen = new Set();
      const places = [];
      here.forEach((card, n) => {
        if (!card[side]) return;
        const row = Math.floor(n / g.cols);
        const col = side === 'front' ? n % g.cols : g.cols - 1 - (n % g.cols);
        const [x, top] = [g.x + col * g.w, g.y + (g.rows - row) * g.h];
        let at = [1, 0, 0, -1, x, top];
        if (g.turned) at = side === 'front' ? [0, -1, -1, 0, x + g.w, top] : [0, 1, 1, 0, x, top - g.h];
        // color may run past the outside edge of the group, but never onto a neighbor
        const b = Math.min(card[side].bleed, g.x, g.y);
        const used = Math.ceil(here.length / g.cols);
        const out = [
          col === 0 ? b : 0,
          row === used - 1 ? b : 0,
          col === g.cols - 1 ? b : 0,
          row === 0 ? b : 0,
        ];
        places.push({
          card,
          side,
          at,
          clip: [x - out[0], top - g.h - out[1], g.w + out[0] + out[2], g.h + out[1] + out[3]],
          // screen readers read each card once on a page, not ten times
          tagged: !seen.has(card),
        });
        seen.add(card);
      });
      pages.push({ w: g.W, h: g.H, places, lines });
    }
  }
  return pages;
}
