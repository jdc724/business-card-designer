// The guide page. Run "npm run build" after editing, and "npm run links" to check the sources.
export const SOURCES = [
  [
    'How to prepare business card files for print',
    'VistaPrint',
    'https://www.vistaprint.com/hub/business-card-file-prep/',
  ],
  ['Business card design guidelines', 'MOO', 'https://www.moo.com/us/design-guidelines/business-cards.html'],
  [
    'What is bleed?',
    'University of Minnesota Printing Services',
    'https://printing.umn.edu/tools/what-is-bleed.html',
  ],
  ['Template 5371, business cards, 10 per sheet', 'Avery', 'https://www.avery.com/templates/5371'],
  [
    '2D code implementation and marking size',
    'Keyence',
    'https://www.keyence.com/resources/2d-code-implementation-and-marking-size_689117.jsp',
  ],
  [
    'Understanding contrast (minimum)',
    'W3C',
    'https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html',
  ],
  ['PDF Accessibility Checker (PAC)', 'PDF/UA Foundation', 'https://pac.pdf-accessibility.org/en'],
];

export const GUIDE = `
<nav aria-labelledby="toc"><h2 id="toc">On this page</h2><ul class="ticks">
<li><a href="#size">Size</a></li>
<li><a href="#bleed">Bleed, cut line and safe area</a></li>
<li><a href="#shop">Order from a print shop</a></li>
<li><a href="#home">Print at home or at work</a></li>
<li><a href="#read">Make it easy to read</a></li>
<li><a href="#codes">QR codes</a></li>
<li><a href="#pdf">Accessible PDFs</a></li>
<li><a href="#team">Cards for a team</a></li>
</ul></nav>

<h2 id="size">Size</h2>
<p>Use the size that is usual where you’ll hand the cards out, so they fit in a wallet.</p>
<div class="scroll" role="region" aria-labelledby="sizes" tabindex="0"><table>
<caption id="sizes">Sizes you can choose, before and after trimming.</caption>
<thead><tr><th scope="col">Size</th><th scope="col">Finished card</th><th scope="col">File with bleed</th></tr></thead>
<tbody>
<tr><th scope="row">US and Canada</th><td>3.5 × 2 in</td><td>3.75 × 2.25 in</td></tr>
<tr><th scope="row">Europe</th><td>85 × 55 mm</td><td>91 × 61 mm</td></tr>
<tr><th scope="row">Japan</th><td>91 × 55 mm</td><td>97 × 61 mm</td></tr>
<tr><th scope="row">Square</th><td>2.5 × 2.5 in</td><td>2.75 × 2.75 in</td></tr>
</tbody></table></div>

<h2 id="bleed">Bleed, cut line and safe area</h2>
<p>Cutting machines can be off by a hair. Three lines keep that from showing. Turn on <strong>Show the cut line and safe area</strong> in the designer to see two of them.</p>
<ul class="ticks">
<li><strong>Bleed</strong> is color that runs past the edge and gets cut off. Without it, a small miss leaves a white sliver.</li>
<li><strong>The cut line</strong> is the edge of the finished card.</li>
<li><strong>The safe area</strong> starts 1/8 inch inside the cut line. Words and logos stay inside it.</li>
</ul>
<p>These cards have 1/8 inch of bleed, or 3 mm for sizes in millimeters. That’s the most common request, but it isn’t universal. MOO, for example, asks for less. Check what your printer wants before you order.</p>

<h2 id="shop">Order from a print shop</h2>
<ol class="ticks">
<li>Clear everything marked <strong>Fix</strong> under Check.</li>
<li>Choose <strong>Download print PDF</strong>. Leave cut marks off unless the shop asks for them.</li>
<li>Upload the file. Page 1 is the front and page 2 is the back.</li>
<li>Look closely at the proof, and read every number aloud.</li>
</ol>
<p>The PDF uses RGB color, and the shop converts it to ink. Bright colors often print duller. If an exact color matters, give the shop your Pantone or CMYK values and ask for a printed proof.</p>

<h2 id="home">Print at home or at work</h2>
<p>The sheet PDF fills a page with cards. On US Letter paper, the 3.5 by 2 inch size lines up with sheets of 10 that have no gaps between cards, such as Avery 5371 and 8371. Some glossy sheets have a gap down the middle and won’t line up.</p>
<ol class="ticks">
<li>Print one page on plain paper first, and hold it against the card stock in front of a light.</li>
<li>In the print window, choose <strong>Actual size</strong> or 100%. “Fit to page” makes the cards too small.</li>
<li>For two sides, choose to flip on the <strong>long edge</strong>. The backs are already in mirror order.</li>
</ol>

<h2 id="read">Make it easy to read</h2>
<ul class="ticks">
<li><strong>Leave things out.</strong> Every line you remove makes the rest larger. Most people need one phone number, an email and a website.</li>
<li><strong>Keep words at 8 point or more.</strong> The app warns you below 8, and asks for a fix below 7.</li>
<li><strong>Use strong contrast.</strong> WCAG asks for 4.5 to 1. The designer always picks a text color that meets it. Logos and photos are yours to check.</li>
<li><strong>Choose matte paper.</strong> Glare makes glossy cards harder to read and to write on.</li>
<li><strong>Offer another way in.</strong> A contact file or QR code lets someone use their own text size or screen reader.</li>
</ul>

<h2 id="codes">QR codes</h2>
<p>A code can save your details to a phone, or open a web page. A short web address makes larger squares, which are easier to scan. If your details might change, link to a page that you can update.</p>
<ul class="ticks">
<li>Leave blank space around the code, at least as wide as four of its squares. The designer does this for you.</li>
<li>Write the same details in words. Not everyone can use the code.</li>
<li>Scan a printed card with two different phones before you order.</li>
</ul>

<h2 id="pdf">Accessible PDFs</h2>
<p>Coworkers and print buyers may open your PDF with a screen reader. Each one has real text, a reading order, a title, a language, and descriptions for logos, photos and QR codes. On a full sheet, a screen reader hears each card once, not ten times.</p>
<p>The files are built to the PDF/UA-1 standard. To test one yourself on Windows, open it in <a href="https://pac.pdf-accessibility.org/en">PAC</a>, a free checker.</p>
<p>If a card uses letters that its font doesn’t have, such as Arabic or Chinese, those lines become sharp pictures with the words as their description.</p>

<h2 id="team">Cards for a team</h2>
<p>Design one card first. Then open <a href="../#team">Team</a> and paste a spreadsheet with a row for each person. These are the columns:</p>
<div class="scroll" role="region" aria-labelledby="columns" tabindex="0"><table>
<caption id="columns">Only name is required. Columns can be in any order.</caption>
<thead><tr><th scope="col">Column</th><th scope="col">What it holds</th></tr></thead>
<tbody>
<tr><th scope="row">name</th><td>The full name. Separate first name and last name columns work too.</td></tr>
<tr><th scope="row">credentials</th><td>Degrees and licenses, such as MPH</td></tr>
<tr><th scope="row">pronouns</th><td>Optional, and best left to each person</td></tr>
<tr><th scope="row">job title, department</th><td>What they do and where</td></tr>
<tr><th scope="row">phone, mobile, email</th><td>How to reach them</td></tr>
<tr><th scope="row">website, address</th><td>If these are empty, your own card’s are used.</td></tr>
</tbody></table></div>
`;
