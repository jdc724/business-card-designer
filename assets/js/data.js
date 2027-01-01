// Everything people choose from: sizes, layouts, backs, patterns, fonts, colors and example cards.

// Lengths are in points, 72 to the inch. Bleed is the extra color that gets trimmed off.
const mm = (n) => (n * 72) / 25.4;
export const SIZES = {
  us: { name: 'US and Canada', about: '3.5 × 2 in', w: 252, h: 144, bleed: 9 },
  eu: { name: 'Europe', about: '85 × 55 mm', w: mm(85), h: mm(55), bleed: mm(3) },
  jp: { name: 'Japan', about: '91 × 55 mm', w: mm(91), h: mm(55), bleed: mm(3) },
  square: { name: 'Square', about: '2.5 × 2.5 in', w: 180, h: 180, bleed: 9 },
};
export const PAPERS = {
  letter: { name: 'US Letter', w: 612, h: 792 },
  a4: { name: 'A4', w: mm(210), h: mm(297) },
};

export const LAYOUTS = [
  { id: 'columns', name: 'Two columns', use: 'Plenty of details' },
  { id: 'panel', name: 'Color panel', use: 'A strong logo', pattern: true },
  { id: 'band', name: 'Color band', use: 'Easy to scan' },
  { id: 'big', name: 'Big name', use: 'People who network' },
  { id: 'center', name: 'Centered', use: 'Formal roles' },
  { id: 'header', name: 'Organization first', use: 'Agencies and teams' },
  { id: 'photo', name: 'Photo', use: 'Being recognized', photo: true },
  { id: 'code', name: 'QR code', use: 'Saving contacts fast', code: true },
];
export const BACKS = [
  { id: 'brand', name: 'Brand', pattern: true },
  { id: 'code', name: 'QR code', code: true },
  { id: 'message', name: 'Message' },
  { id: 'visit', name: 'Appointment' },
  { id: 'none', name: 'Blank' },
];
export const PATTERNS = [
  ['none', 'Plain'],
  ['hills', 'Hills'],
  ['rings', 'Rings'],
  ['tiles', 'Tiles'],
  ['steps', 'Steps'],
  ['dots', 'Dots'],
];
export const SCHEMES = [
  ['light', 'White'],
  ['main', 'Brand color'],
  ['accent', 'Accent color'],
];

// file name in assets/fonts, name people see, kind
export const FONTS = {
  public: ['PublicSans', 'Public Sans', 'Clear and neutral'],
  atkinson: ['AtkinsonHyperlegibleNext', 'Atkinson Hyperlegible Next', 'Made for low vision'],
  archivo: ['Archivo', 'Archivo', 'Strong and compact'],
  nunito: ['NunitoSans', 'Nunito Sans', 'Soft and friendly'],
  source: ['SourceSerif4', 'Source Serif 4', 'Classic serif'],
  bitter: ['Bitter', 'Bitter', 'Sturdy slab serif'],
};

// name, background, text, accent. validate.mjs checks that text is readable on every background.
export const PALETTES = [
  ['Evergreen', '#0c3a34', '#ffffff', '#f4e47c'],
  ['Navy', '#17305c', '#ffffff', '#ffb35c'],
  ['Brick', '#8c2f1b', '#ffffff', '#ffd9a8'],
  ['Ocean', '#07566b', '#ffffff', '#a8f0d8'],
  ['Ink', '#16181d', '#ffffff', '#ff8a5c'],
  ['Plum', '#54234f', '#ffffff', '#ffc2d4'],
  ['Sky', '#d6ecfa', '#10283d', '#0f5c94'],
  ['Marigold', '#ffc845', '#26200d', '#7a2e0e'],
];

// The first six match the brand files from OG Image Builder, so one file works in both.
export const BRAND = {
  name: 'Your organization',
  bg: '#0c3a34',
  ink: '#ffffff',
  accent: '#f4e47c',
  font: 'public',
  logo: null,
  tile: false,
  showName: true,
};

// id, label, longest sensible length, and how a browser can help fill it in
export const DETAILS = [
  ['name', 'Name', 60, { autocomplete: 'name' }],
  ['creds', 'Credentials', 40, { hint: 'Such as MPH or RN' }],
  ['pronouns', 'Pronouns', 24, {}],
  ['title', 'Job title', 90, { autocomplete: 'organization-title' }],
  ['team', 'Department or program', 90, {}],
  ['phone', 'Phone', 40, { type: 'tel', autocomplete: 'tel' }],
  ['mobile', 'Mobile', 40, { type: 'tel' }],
  ['email', 'Email', 100, { type: 'email', autocomplete: 'email' }],
  ['web', 'Website', 100, { inputmode: 'url', autocomplete: 'url' }],
  ['address', 'Address', 160, { long: true }],
];
export const PEOPLE = DETAILS.map(([id]) => id);

// Languages that a screen reader needs to know about when it reads the PDF.
export const LANGUAGES = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  ar: 'Arabic',
  zh: 'Chinese',
  de: 'German',
  ht: 'Haitian Creole',
  hmn: 'Hmong',
  ja: 'Japanese',
  ko: 'Korean',
  pt: 'Portuguese',
  ru: 'Russian',
  so: 'Somali',
  tl: 'Tagalog',
  vi: 'Vietnamese',
};

export const CARD = {
  layout: 'columns',
  scheme: 'light',
  size: 'us',
  tall: false,
  large: false,
  pattern: 'hills',
  name: '',
  creds: '',
  pronouns: '',
  title: '',
  team: '',
  phone: '',
  mobile: '',
  email: '',
  web: '',
  address: '',
  photo: null,
  x: 50,
  y: 50,
  zoom: 100,
  back: 'brand',
  backScheme: 'main',
  headline: '',
  message: '',
  lang: 'en',
  backLang: 'en',
  code: 'contact',
  link: '',
};

// The people, places and numbers here are invented.
const PLACE = { web: 'example.org', address: '210 Harbor Street, Suite 300\nLakeview, MI 49999' };
export const EXAMPLES = [
  [
    'Public health nurse',
    {
      ...PLACE,
      layout: 'columns',
      pattern: 'hills',
      name: 'Dana Reyes',
      creds: 'MSN, RN',
      title: 'Public health nurse',
      team: 'Maternal and child health',
      phone: '(555) 555-0142',
      email: 'dreyes@example.org',
      back: 'brand',
      backScheme: 'main',
    },
  ],
  [
    'Epidemiologist',
    {
      ...PLACE,
      layout: 'panel',
      pattern: 'rings',
      name: 'Sam Okafor',
      creds: 'MPH',
      pronouns: 'he/him',
      title: 'Senior epidemiologist',
      phone: '(555) 555-0118',
      email: 'sokafor@example.org',
      back: 'code',
      backScheme: 'main',
      headline: 'Scan to save my contact details',
    },
  ],
  [
    'Outreach worker',
    {
      ...PLACE,
      layout: 'big',
      scheme: 'main',
      pattern: 'dots',
      name: 'Lucía Ferrer',
      title: 'Community health worker',
      mobile: '(555) 555-0167',
      email: 'lferrer@example.org',
      back: 'message',
      backScheme: 'accent',
      headline: '¿Necesita ayuda?',
      message:
        'Le ayudamos a encontrar una clínica, vacunas y seguro médico. Es gratis. Llame o envíe un mensaje de texto.',
      backLang: 'es',
    },
  ],
  [
    'Clinic front desk',
    {
      ...PLACE,
      layout: 'band',
      pattern: 'steps',
      name: 'Lakeview Clinic',
      title: 'Vaccines, testing and family planning',
      phone: '(555) 555-0100',
      email: 'clinic@example.org',
      back: 'visit',
      backScheme: 'light',
      headline: 'Your next visit',
      message: 'Need to change it? Call (555) 555-0100.',
    },
  ],
  [
    'Director',
    {
      ...PLACE,
      layout: 'center',
      pattern: 'tiles',
      name: 'Dr. Amara Lindqvist',
      creds: 'DrPH',
      title: 'Health officer',
      phone: '(555) 555-0101',
      email: 'alindqvist@example.org',
      back: 'brand',
      backScheme: 'main',
    },
  ],
  [
    'Inspector',
    {
      ...PLACE,
      layout: 'code',
      pattern: 'steps',
      name: 'Theo Nakamura',
      creds: 'REHS',
      title: 'Food safety inspector',
      team: 'Environmental health',
      phone: '(555) 555-0129',
      email: 'tnakamura@example.org',
      web: '',
      address: '',
      back: 'message',
      backScheme: 'main',
      headline: 'Questions about your inspection?',
      message: 'Call or email me. I’m happy to walk through the report with you.',
    },
  ],
];

// Columns for making cards for a whole team, in the order of the sample file.
export const COLUMNS = PEOPLE;
