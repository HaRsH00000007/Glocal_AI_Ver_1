// Variant: Glocal LPO (deep navy, champagne, cream, taupe; palette from glocallpo.com).
//
// A dark identity: every original surface, light or dark, lands on a navy step, and text
// lands on mist. Accent fills become violet; the orange call-to-action fills become aqua with
// navy text. Surface-aware custom properties (--gp-*) let text follow the surface it sits on.
// Table format: see scripts/variants/neobrutal.mjs.
export const PALETTE = {
  void: '#04060f', navy: '#070c1e', navy2: '#0b1228', navy3: '#111a35', navy4: '#1a2444',
  indigo: '#241f33', indigoDeep: '#0a0f22', indigoPale: '#0e1530',
  violet: '#8e6954', violetHi: '#c9a27e', lilac: '#c9b9b0',
  aqua: '#dec4a5', aquaPale: '#efe0cc',
  mist: '#fff8f2', mist2: '#e6ddd5', muted: '#b3a69b',
};
const P = PALETTE;

const BASE = [
  `--gp-accent:${P.aqua}`, `--gp-accent2:${P.aquaPale}`, `--gp-white:${P.mist}`, `--gp-fg:${P.mist}`,
  `--gp-fg2:${P.mist2}`, `--gp-muted:${P.muted}`, `--gp-deep:${P.lilac}`, `--gp-hot:${P.violetHi}`,
  '--gp-line:rgba(255, 248, 242,.14)', '--gp-line2:rgba(255, 248, 242,.3)', `--gp-glow:${P.violet}`,
].join(';');

// text-like entry: the surface variable when opaque, and the same variable at the token's
// opacity (color-mix) when translucent, so ink follows the surface it lands on
const t = (v, fallback, alpha) => ({ solid: `var(${v},${fallback})`, alpha: alpha === undefined ? fallback : alpha, mix: true });

export default {
  name: 'lpo',
  // the site is presented as Glocal AI (scripts/brand.mjs)
  brand: { name: 'Glocal AI' },
  dist: 'dist',
  port: 4321,
  prefix: '--gp-',
  styles: ['/styles/lpo.css'],
  scripts: ['/scripts/lpo.js'],

  ctx: {
    dark: BASE,
    light: BASE,
    // violet / indigo fills
    accent: [`--gp-accent:#ffffff`, `--gp-accent2:#ffffff`, `--gp-white:#ffffff`, `--gp-fg:#ffffff`, `--gp-fg2:#f5f5f5`,
      `--gp-muted:#e5e5e5`, `--gp-deep:#ffffff`, `--gp-hot:#ffffff`, '--gp-line:rgba(255,255,255,.3)',
      '--gp-line2:rgba(255,255,255,.5)', `--gp-glow:${P.violet}`].join(';'),
    // aqua fills (were orange call-to-actions): navy ink on top
    orange: [`--gp-accent:${P.navy}`, `--gp-accent2:${P.navy}`, `--gp-white:${P.navy}`, `--gp-fg:${P.navy}`, `--gp-fg2:${P.navy}`,
      '--gp-muted:rgba(7, 12, 30,.72)', `--gp-deep:${P.navy}`, `--gp-hot:${P.navy}`, '--gp-line:rgba(7, 12, 30,.25)',
      '--gp-line2:rgba(7, 12, 30,.45)', `--gp-glow:${P.aqua}`].join(';'),
  },
  whiteTextCtx: '',
  lineVar: 'var(--gp-line,rgba(255, 248, 242,.14))',
  // custom properties are mapped by what they paint where they are read (see collectUses)
  varRoles: true,
  // off-palette pale tints (creams, blush, pastel washes) are light surfaces too: on a dark skin
  // they must land on navy like the rest
  refineOther: (h, s, l) => (l >= 0.86 ? 'paper' : null),

  map: {
    bg: { white: P.navy, paper: P.navy2, silver: P.navy3, grey: P.navy4, ink: P.void, ink2: '#060a19',
      teal: P.violet, blue: P.violet, mint: P.indigo, mintPale: P.indigoPale, deep: P.indigoDeep, orange: P.aqua },
    grad: { white: P.navy, paper: P.navy2, silver: P.navy3, ink: P.void, ink2: '#060a19',
      teal: P.violet, mint: '#3a2e2a', mintPale: P.navy2, deep: '#151a30', blue: P.violet, orange: P.aqua },
    // gradients clipped to text (background-clip: text): light, glowing stops
    gradText: { white: P.mist, paper: P.mist2, silver: P.muted, grey: P.muted, ink: P.mist, ink2: P.mist2,
      teal: P.aqua, blue: P.violetHi, mint: P.aquaPale, mintPale: P.aquaPale, deep: P.lilac, orange: P.violetHi },
    text: {
      white: t('--gp-white', P.mist), paper: t('--gp-white', P.mist),
      silver: t('--gp-muted', '#c9b9b0', P.mist), grey: t('--gp-muted', P.muted, P.mist),
      ink: t('--gp-fg', P.mist), ink2: t('--gp-fg2', P.mist2, P.mist),
      teal: t('--gp-accent', P.aqua), blue: t('--gp-accent', P.aqua),
      mint: t('--gp-accent2', P.aquaPale, P.aqua), mintPale: t('--gp-accent2', P.aquaPale, P.aqua),
      deep: t('--gp-deep', P.lilac), orange: t('--gp-hot', P.violetHi, P.violet),
    },
    border: {
      white: { solid: 'rgba(255, 248, 242,.55)', alpha: P.mist },
      paper: { solid: 'var(--gp-line,rgba(255, 248, 242,.14))', alpha: null },
      silver: { solid: 'var(--gp-line,rgba(255, 248, 242,.14))', alpha: null },
      mintPale: { solid: 'var(--gp-line,rgba(255, 248, 242,.14))', alpha: null },
      grey: { solid: 'rgba(255, 248, 242,.22)', alpha: P.mist },
      ink: { solid: 'var(--gp-line2,rgba(255, 248, 242,.3))', alpha: P.mist },
      ink2: { solid: 'var(--gp-line2,rgba(255, 248, 242,.3))', alpha: P.mist },
      teal: t('--gp-accent', P.aqua), mint: t('--gp-accent', P.aqua), blue: t('--gp-accent', P.aqua),
      deep: P.violet, orange: P.aqua,
    },
    svg: { white: P.mist, paper: P.navy3, silver: '#3a4378', grey: P.muted, ink: P.mist, ink2: P.mist2,
      teal: P.aqua, blue: P.violet, mint: P.aquaPale, mintPale: P.navy3, deep: P.lilac, orange: P.aqua },
    // fallback for custom properties read both as text and as a surface (or never read):
    // neutrals act as surfaces, saturated colours as accents that must stay readable on navy
    var: { white: P.navy, paper: P.navy2, silver: P.navy3, ink: P.void, ink2: '#060a19',
      teal: { solid: `var(--gp-accent,${P.aqua})`, alpha: P.violet }, blue: { solid: `var(--gp-accent,${P.aqua})`, alpha: P.violet },
      mint: P.aquaPale, mintPale: P.indigoPale, deep: P.aqua, orange: P.violetHi },
    canvas: { white: P.mist, ink: P.navy, ink2: P.navy2, teal: P.aqua, mint: P.aquaPale, mintPale: P.indigoPale,
      deep: P.violet, blue: P.violet, orange: P.aqua },
  },
};
