// Writes a tagged PDF/UA-1 file from a page plan: real text in embedded fonts, structure tree, reading order,
// descriptions for pictures, language and title. Decoration and repeated cards are marked as artifacts.

const f = (n) => String(Math.round(n * 1000) / 1000);
const latin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
const hex = (n) => n.toString(16).toUpperCase().padStart(4, '0');
const units = (s) => Array.from({ length: s.length }, (_, i) => hex(s.charCodeAt(i))).join('');
const utf16 = (s) => `<FEFF${units(s)}>`;
const xml = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
/** Grays use black ink alone, so that small type stays sharp on a press. */
const color = (h, stroke) => {
  const [r, g, b] = [1, 3, 5].map((i) => f(parseInt(h.slice(i, i + 2), 16) / 255));
  const op = r === g && g === b ? [r, 'g'] : [`${r} ${g} ${b}`, 'rg'];
  return `${op[0]} ${stroke ? op[1].toUpperCase() : op[1]}`;
};
async function squeeze(bytes) {
  const out = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Gets a picture ready. JPEG for photos, and exact pixels with transparency for everything else. */
export async function pdfImage(canvas, photo = false) {
  const { width, height } = canvas;
  if (photo) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.93));
    return { width, height, jpeg: new Uint8Array(await blob.arrayBuffer()) };
  }
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  const rgb = new Uint8Array(width * height * 3);
  const alpha = new Uint8Array(width * height);
  let clear = false;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    rgb.set([data[i], data[i + 1], data[i + 2]], p * 3);
    alpha[p] = data[i + 3];
    clear ||= data[i + 3] < 255;
  }
  return { width, height, rgb, alpha: clear ? alpha : null };
}

/**
 * plan: pages from print.js.
 * options: { title, author, lang, fonts: { r, b }, images: { logo, photo }, picture(line, size, bold, color) }
 * images hold what pdfImage returns. picture returns { image, x, y, w, h } for words the fonts can't show.
 */
export async function makePdf(plan, { title, author, lang, fonts, images, picture }) {
  const used = { r: new Map(), b: new Map() };
  const pictures = []; // every picture in the file, in the order it is numbered
  const nameOf = (image) => {
    if (!pictures.includes(image)) pictures.push(image);
    return `I${pictures.indexOf(image)}`;
  };
  const el = (type, parent, attrs = '') => {
    const e = { type, parent, attrs, kids: [] };
    parent?.kids.push(e);
    return e;
  };
  const root = el('Document', null);
  const inLang = (code) => (code && code !== lang ? `/Lang (${code}) ` : '');

  /* ---------- drawing ---------- */
  const glyphs = (line, bold, more) => {
    const font = fonts[bold ? 'b' : 'r'];
    const keep = used[bold ? 'b' : 'r'];
    // a closing space keeps the last word apart from the next line when it is copied or read aloud
    const { glyphs: list } = font.place(line.t + (more ? ' ' : ''));
    let out = '<';
    list.forEach(({ ch, g, x }, i) => {
      if (!keep.has(g)) keep.set(g, ch);
      out += hex(g);
      const next = list[i + 1];
      const nudge = next ? Math.round((x + font.advance(g) - next.x) * 1000) : 0;
      if (nudge) out += `> ${nudge} <`;
    });
    return `${out}>`;
  };
  const trace = (path) =>
    path
      .map(([step, ...n]) =>
        step === 'Z' ? 'h' : `${n.map(f).join(' ')} ${{ M: 'm', L: 'l', C: 'c' }[step]}`,
      )
      .join(' ');
  const round = ({ x, y, w, h, r }) => {
    const k = r * 0.4477;
    const [X, Y] = [x + w, y + h];
    return trace([
      ['M', x + r, y],
      ['L', X - r, y],
      ['C', X - k, y, X, y + k, X, y + r],
      ['L', X, Y - r],
      ['C', X, Y - k, X - k, Y, X - r, Y],
      ['L', x + r, Y],
      ['C', x + k, Y, x, Y - k, x, Y - r],
      ['L', x, y + r],
      ['C', x, y + k, x + k, y, x + r, y],
      ['Z'],
    ]);
  };
  const box = (b) => `${f(b.x)} ${f(b.y)} ${f(b.w)} ${f(b.h)} re`;
  const shape = (o) => {
    if (o.type === 'rect') return `${color(o.fill)} ${o.r ? round(o) : box(o)} f`;
    if (o.type === 'path')
      return o.stroke
        ? `${color(o.stroke, true)} ${f(o.line)} w ${trace(o.path)} S`
        : `${color(o.fill)} ${trace(o.path)} f`;
    return `q ${box(o)} W n ${o.ops.map(shape).join('\n')} Q`;
  };
  const show = (image, b) =>
    `q ${b.clip ? `${box(b.clip)} W n ` : ''}${f(b.w)} 0 0 ${f(-b.h)} ${f(b.x)} ${f(b.y + b.h)} cm /${nameOf(image)} Do Q`;

  async function draw(page, place) {
    const side = place.card[place.side];
    const m = place.at;
    const sect = place.tagged ? el('Sect', root) : null;
    const on = (b) => {
      const xs = [b.x, b.x + b.w].flatMap((x) => [b.y, b.y + b.h].map((y) => m[0] * x + m[2] * y + m[4]));
      const ys = [b.x, b.x + b.w].flatMap((x) => [b.y, b.y + b.h].map((y) => m[1] * x + m[3] * y + m[5]));
      const all = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      return [Math.max(0, all[0]), Math.max(0, all[1]), Math.min(page.w, all[2]), Math.min(page.h, all[3])];
    };
    const figure = (parent, alt, b, more = '') =>
      el(
        'Figure',
        parent,
        `/Alt ${utf16(alt)} /A <</O /Layout /Placement /Block /BBox [${on(b).map(f).join(' ')}]>> ${more}`,
      );
    const mark = (owner, ops) => {
      if (!owner) return page.ops.push(...ops);
      page.ops.push(`/${owner.type} <</MCID ${page.owners.length}>> BDC`, ...ops, 'EMC');
      owner.kids.push({ page: page.index, mcid: page.owners.length });
      page.owners.push(owner);
    };

    page.ops.push('q');
    if (place.clip) page.ops.push(`${place.clip.map(f).join(' ')} re W n`);
    page.ops.push(`${m.map(f).join(' ')} cm`);
    if (!sect) page.ops.push('/Artifact BMC');
    for (const o of side.ops) {
      if (['rect', 'path', 'clip'].includes(o.type))
        page.ops.push(...(sect ? ['/Artifact BMC', shape(o), 'EMC'] : [shape(o)]));
      else if (o.type === 'image') mark(sect && figure(sect, o.alt, o.clip ?? o), [show(images[o.key], o)]);
      else if (o.type === 'code')
        mark(sect && figure(sect, o.alt, o), [
          `${color(o.fill)} ${o.rows.map(([x, y, w, h]) => box({ x, y, w, h })).join(' ')} f`,
        ]);
      else {
        const owner = sect && el(o.tag, sect, inLang(o.lang));
        if (o.foreign) {
          const drawn = [];
          for (const line of o.lines) drawn.push(await picture(line, o.size, o.bold, o.color));
          const x = Math.min(...drawn.map((p) => p.x));
          const y = Math.min(...drawn.map((p) => p.y));
          const all = {
            x,
            y,
            w: Math.max(...drawn.map((p) => p.x + p.w)) - x,
            h: Math.max(...drawn.map((p) => p.y + p.h)) - y,
          };
          mark(
            owner && figure(owner, o.lines.map((l) => l.t).join(' '), all),
            drawn.map((p) => show(p.image, p)),
          );
        } else
          mark(owner, [
            `BT ${color(o.color)} /F${o.bold ? 'b' : 'r'} ${f(o.size)} Tf`,
            ...o.lines.map(
              (line, i) =>
                `1 0 0 -1 ${f(line.x)} ${f(line.y)} Tm [${glyphs(line, o.bold, i < o.lines.length - 1)}] TJ`,
            ),
            'ET',
          ]);
      }
    }
    if (!sect) page.ops.push('EMC');
    page.ops.push('Q');
  }
  const pages = [];
  for (const [index, p] of plan.entries()) {
    const page = { ...p, index, ops: [], owners: [] };
    pages.push(page);
    for (const place of p.places) await draw(page, place);
    if (p.lines.length)
      page.ops.push(
        '/Artifact BMC 0 G 0.4 w',
        ...p.lines.map((l) => `${f(l[0])} ${f(l[1])} m ${f(l[2])} ${f(l[3])} l S`),
        'EMC',
      );
  }

  /* ---------- objects ---------- */
  const objects = [];
  const ref = (n) => `${n} 0 R`;
  const reserve = () => objects.push(null);
  const set = (n, body) => (objects[n - 1] = body);
  const add = (body) => objects.push(body);
  const stream = async (bytes, dict = '', raw = false) => {
    const data = raw ? bytes : await squeeze(bytes);
    return [
      `<<${dict}${raw ? '' : '/Filter /FlateDecode '}/Length ${data.length}>>\nstream\n`,
      data,
      '\nendstream',
    ];
  };
  const catalog = reserve();
  const tree = reserve();
  const pagesId = reserve();
  const pageIds = pages.map(reserve);

  const fontIds = {};
  for (const key of ['r', 'b']) {
    if (!used[key].size) continue;
    const font = fonts[key];
    const file = add(await stream(font.bytes, `/Length1 ${font.bytes.length} `));
    const desc = add(
      `<</Type /FontDescriptor /FontName /${font.name} /Flags 32 /FontBBox [${font.box.map(f).join(' ')}] /ItalicAngle 0 /Ascent ${f(font.up)} /Descent ${f(font.down)} /CapHeight ${f(font.cap)} /StemV ${key === 'b' ? 140 : 85} /FontFile2 ${ref(file)}>>`,
    );
    const list = [...used[key]].sort((a, b) => a[0] - b[0]);
    const cid = add(
      `<</Type /Font /Subtype /CIDFontType2 /BaseFont /${font.name} /CIDSystemInfo <</Registry (Adobe) /Ordering (Identity) /Supplement 0>> /FontDescriptor ${ref(desc)} /DW 1000 /W [${list.map(([g]) => `${g} [${f(font.advance(g) * 1000)}]`).join(' ')}] /CIDToGIDMap /Identity>>`,
    );
    const chunks = [];
    for (let i = 0; i < list.length; i += 100) {
      const part = list.slice(i, i + 100);
      chunks.push(
        `${part.length} beginbfchar\n${part.map(([g, ch]) => `<${hex(g)}> <${units(ch)}>`).join('\n')}\nendbfchar`,
      );
    }
    const uni = add(
      await stream(
        latin(
          `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`,
        ),
      ),
    );
    fontIds[key] = add(
      `<</Type /Font /Subtype /Type0 /BaseFont /${font.name} /Encoding /Identity-H /DescendantFonts [${ref(cid)}] /ToUnicode ${ref(uni)}>>`,
    );
  }
  const imageIds = [];
  for (const image of pictures) {
    const shared = `/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /BitsPerComponent 8 `;
    if (image.jpeg) {
      imageIds.push(
        add(await stream(image.jpeg, `${shared}/ColorSpace /DeviceRGB /Filter /DCTDecode `, true)),
      );
      continue;
    }
    const mask = image.alpha && add(await stream(image.alpha, `${shared}/ColorSpace /DeviceGray `));
    imageIds.push(
      add(await stream(image.rgb, `${shared}/ColorSpace /DeviceRGB ${mask ? `/SMask ${ref(mask)} ` : ''}`)),
    );
  }

  // structure elements
  const all = [];
  const walk = (e) => {
    e.id = reserve();
    all.push(e);
    e.kids.forEach((k) => k.type && walk(k));
  };
  walk(root);
  for (const e of all) {
    const kids = e.kids.map((k) =>
      k.type ? ref(k.id) : `<</Type /MCR /Pg ${ref(pageIds[k.page])} /MCID ${k.mcid}>>`,
    );
    set(
      e.id,
      `<</Type /StructElem /S /${e.type} /P ${ref(e.parent?.id ?? tree)} ${e.attrs}/K [${kids.join(' ')}]>>`,
    );
  }
  const parentTree = add(
    `<</Nums [${pages.map((p, i) => `${i} [${p.owners.map((o) => ref(o.id)).join(' ')}]`).join(' ')}]>>`,
  );
  set(
    tree,
    `<</Type /StructTreeRoot /K [${ref(root.id)}] /ParentTree ${ref(parentTree)} /ParentTreeNextKey ${pages.length}>>`,
  );
  const resources = add(
    `<</Font <<${Object.entries(fontIds)
      .map(([k, id]) => `/F${k} ${ref(id)}`)
      .join(' ')}>> /XObject <<${imageIds.map((id, i) => `/I${i} ${ref(id)}`).join(' ')}>>>>`,
  );
  for (const p of pages) {
    const content = add(await stream(latin(p.ops.join('\n'))));
    const edge = (name, b) => (b ? `/${name} [${b.map(f).join(' ')}] ` : '');
    set(
      pageIds[p.index],
      `<</Type /Page /Parent ${ref(pagesId)} /MediaBox [0 0 ${f(p.w)} ${f(p.h)}] ${edge('BleedBox', p.bleed)}${edge('TrimBox', p.trim)}/Resources ${ref(resources)} /Contents ${ref(content)} /StructParents ${p.index} /Tabs /S>>`,
    );
  }
  set(pagesId, `<</Type /Pages /Kids [${pageIds.map(ref).join(' ')}] /Count ${pages.length}>>`);

  const now = `${new Date().toISOString().slice(0, 19)}Z`;
  const meta = add(
    await stream(
      new TextEncoder().encode(`<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/"><pdfuaid:part>1</pdfuaid:part><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xml(title)}</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>${xml(author)}</rdf:li></rdf:Seq></dc:creator><dc:language><rdf:Bag><rdf:li>${lang}</rdf:li></rdf:Bag></dc:language><xmp:CreateDate>${now}</xmp:CreateDate><xmp:ModifyDate>${now}</xmp:ModifyDate></rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`),
      '/Type /Metadata /Subtype /XML ',
      true,
    ),
  );
  const date = `(D:${now.replace(/[-:TZ]/g, '')}Z)`;
  const info = add(
    `<</Title ${utf16(title)} /Author ${utf16(author)} /CreationDate ${date} /ModDate ${date}>>`,
  );
  set(
    catalog,
    `<</Type /Catalog /Pages ${ref(pagesId)} /Lang (${lang}) /MarkInfo <</Marked true>> /StructTreeRoot ${ref(tree)} /ViewerPreferences <</DisplayDocTitle true /PrintScaling /None>> /Metadata ${ref(meta)}>>`,
  );

  /* ---------- file ---------- */
  const parts = [Uint8Array.from([...latin('%PDF-1.7\n%'), 226, 227, 207, 211, 10])];
  const offsets = [];
  let at = parts[0].length;
  const put = (piece) => {
    const bytes = typeof piece === 'string' ? latin(piece) : piece;
    parts.push(bytes);
    at += bytes.length;
  };
  objects.forEach((o, i) => {
    offsets.push(at);
    put(`${i + 1} 0 obj\n`);
    for (const piece of [o].flat()) put(piece);
    put('\nendobj\n');
  });
  const start = at;
  const id = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  put(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${objects.length + 1} /Root ${ref(catalog)} /Info ${ref(info)} /ID [<${id}> <${id}>]>>\nstartxref\n${start}\n%%EOF\n`,
  );
  return new Blob(parts, { type: 'application/pdf' });
}
