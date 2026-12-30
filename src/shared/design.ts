/**
 * The tower's visual language as data: one source for every renderer. The tower serves it as `/design.css`
 * (variables and fonts), and the library as `/lib/design.js`.
 *
 * Paper and ink for chrome; colour is attention. Each scheme fills the same roles: `ink` is text, `enamel` the dark
 * surfaces (terminals, buildings) in both. Text comes in three tiers, `ink`, `muted` and `faint`, each at least 4.5:1
 * on wall, panel and panel-2; `deco` is faint's tone for what is never read (carets, dividers, a missing project
 * colour). `line` divides; `lineStrong` edges a form field, 3:1 on panel; `pEdgeMix` is how much of a project's colour
 * (the rest ink) marks its focus ring and selected edge, 3:1 on panel-2. The five attention colours are named after the
 * board's `Attention`, so `palettes[scheme][card.attention]` is a card's colour, as a fill; its `<attention>Text` is the
 * same hue readable as text on paper, and its `on<Attention>` the text set on it. `added` and `removed` mark a diff's
 * lines: as text and marks on paper, and as a `wash` behind an added or removed line's code, a deeper `gutter` behind
 * its numbers and a deeper `word` behind the words an edited line changed. The `syn*` colours mark code's syntax, each
 * readable on paper, on both washes and on both words. `npm run
 * tool:contrast` measures every pair the renderers draw.
 */
export const palettes = {
  light: {
    wall: '#d9d3bd',
    panel: '#e9e2cc',
    panel2: '#dfd7bf',
    sunk: '#d3c9ae',
    line: '#c4b89c',
    lineStrong: '#817966',
    pEdgeMix: '50%',
    ink: '#28322f',
    muted: '#4c483c',
    faint: '#605a48',
    deco: '#91886f',
    accent: '#2f647c',
    enamel: '#28322f',
    enamel2: '#36423e',
    needs: '#d4413b',
    offered: '#2f647c',
    ready: '#5aa872',
    working: '#e0921a',
    quiet: '#99a197',
    broken: '#7a3530',
    needsText: '#a42e2c',
    readyText: '#326442',
    workingText: '#7d4f09',
    brokenText: '#7a3530',
    onNeeds: '#ffffff',
    onOffered: '#ffffff',
    onReady: '#28322f',
    onWorking: '#28322f',
    onQuiet: '#28322f',
    onBroken: '#ffffff',
    added: '#386938',
    removed: '#a03e35',
    addedWash: '#d2e6bf',
    removedWash: '#f3d2c6',
    addedGutter: '#b9d8a2',
    removedGutter: '#ebb9a9',
    addedWord: '#b4d79a',
    removedWord: '#ecbdad',
    synKeyword: '#7e2f83',
    synString: '#245c35',
    synNumber: '#853e06',
    synComment: '#585240',
    synTitle: '#17507a',
    synType: '#6a4e00',
    synAttr: '#20596c',
    synRegexp: '#912a50',
    shadow: '0 1px 0 #0000000d, 0 6px 16px -10px #28322f66',
    shadowPop: '0 20px 50px -20px #1d262988',
    backdrop: '#1f262866',
  },
  dark: {
    wall: '#1b2321',
    panel: '#232d2a',
    panel2: '#2b3632',
    sunk: '#19201e',
    line: '#36423e',
    lineStrong: '#767e7b',
    pEdgeMix: '100%',
    ink: '#ebe3cd',
    muted: '#beb6a0',
    faint: '#a6a090',
    deco: '#746f61',
    accent: '#86b9cc',
    enamel: '#131917',
    enamel2: '#28322f',
    needs: '#ee5a5a',
    offered: '#86b9cc',
    ready: '#6fbf8a',
    working: '#e9a13a',
    quiet: '#8e9891',
    broken: '#b65c54',
    needsText: '#f6827d',
    readyText: '#6fbf8a',
    workingText: '#e9a13a',
    brokenText: '#d68d85',
    onNeeds: '#131917',
    onOffered: '#131917',
    onReady: '#131917',
    onWorking: '#131917',
    onQuiet: '#131917',
    onBroken: '#ffffff',
    added: '#80b77c',
    removed: '#e28076',
    addedWash: '#233922',
    removedWash: '#492825',
    addedGutter: '#304f36',
    removedGutter: '#663a36',
    addedWord: '#135713',
    removedWord: '#842e29',
    synKeyword: '#ddaaea',
    synString: '#acd58f',
    synNumber: '#f2ad75',
    synComment: '#c1baa4',
    synTitle: '#8ec7ec',
    synType: '#e8c67f',
    synAttr: '#8fc3d6',
    synRegexp: '#fca2ba',
    shadow: '0 1px 0 #00000033, 0 6px 16px -10px #000000aa',
    shadowPop: '0 20px 50px -20px #000000cc',
    backdrop: '#0000008c',
  },
}

/** A colour scheme: `light` or `dark`. */
export type Scheme = keyof typeof palettes

/** The scheme a toggle will draw given the one currently on screen. */
export const otherScheme = (drawn: Scheme): Scheme => drawn === 'dark' ? 'light' : 'dark'

/**
 * A project's colour from config (picked for dark backgrounds) and its mixes, in percent of the project colour: `text`
 * and `wash` with ink and panel, a sign's `plate` and `plateEdge` on panel and its name, `plateText`, on ink. A floor's
 * colour names the floor in one place, the number on its sign (`band`), so every mix is 0: a theme that raises one
 * paints the floor's colour wider than its name.
 */
export const projectMix = { text: 0, wash: 0, plate: 0, plateEdge: 0, plateText: 0 }

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

const toOklab = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255))
  const [l, m, s] = [
    0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
    0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
    0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b,
  ].map(Math.cbrt)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

const fromOklab = ([L, A, B]: number[]) => {
  const [l, m, s] = [L + 0.3963377774 * A + 0.2158037573 * B, L - 0.1055613458 * A - 0.0638541728 * B, L - 0.0894841775 * A - 1.291485548 * B].map((v) => v ** 3)
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return `#${rgb.map((c) => Math.round(Math.min(1, Math.max(0, gamma(c))) * 255).toString(16).padStart(2, '0')).join('')}`
}

/** `color-mix(in oklab, a percent%, b)` of two `#rrggbb` colours, for surfaces that can't take CSS (canvas, WebGL). */
export const mixOklab = (a: string, percent: number, b: string) => {
  const [p, q] = [toOklab(a), toOklab(b)]
  return fromOklab(p.map((v, i) => q[i] + (v - q[i]) * (percent / 100)))
}

/** A project's tones in a scheme from its `#rrggbb` colour, as `projectMix` gives them to pages through `color-mix`. */
export function projectTones(color: string, scheme: Scheme) {
  const { panel, ink } = palettes[scheme]
  return {
    band: color,
    text: mixOklab(color, projectMix.text, ink),
    wash: mixOklab(color, projectMix.wash, panel),
    plate: mixOklab(color, projectMix.plate, panel),
    plateEdge: mixOklab(color, projectMix.plateEdge, panel),
    plateText: mixOklab(color, projectMix.plateText, ink),
  }
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The WCAG contrast ratio of two `#rrggbb` colours, 1 to 21. @since 2.193 */
export const contrastOf = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (hi + 0.05) / (lo + 0.05)
}

/** The contrast a mark that isn't text needs on its surface (WCAG 1.4.11), as a field's edge or a focus ring has. */
export const MARK_CONTRAST = 3

/**
 * `hex` as drawn on `surface` so it reaches `min` contrast: its hue kept, its OKLCH lightness moved away from the
 * surface (darker on light paper, lighter on dark) one step at a time, its chroma eased as it moves so it stays in gamut.
 * A colour that already reaches `min` comes back exactly as given; a colour with no hue stays grey. @since 2.193
 */
export const fitColour = (hex: string, surface: string, min = MARK_CONTRAST): string => {
  if (contrastOf(hex, surface) >= min) return hex
  const [L, A, B] = toOklab(hex)
  const darker = luminance(surface) > 0.18
  for (let step = 1; step <= 100; step++) {
    const next = Math.min(1, Math.max(0, L + (darker ? -step : step) / 100))
    const ease = 1 - Math.abs(next - L) * 0.6
    const out = fromOklab([next, A * ease, B * ease])
    if (contrastOf(out, surface) >= min) return out
  }
  return darker ? '#000000' : '#ffffff'
}

/**
 * The named hues an identity colour may be, each the `#rrggbb` it starts from: like any other colour, fitted to the
 * surface it is drawn on. @since 2.193
 */
export const HUES = {
  teal: '#2fb5a6',
  violet: '#9b7bf0',
  rose: '#e86f9a',
  gold: '#d4a017',
  olive: '#9aa83a',
  steel: '#6f9ccf',
  plum: '#b56bc2',
  moss: '#5fa760',
  sand: '#c9a77a',
  coral: '#ee7b5c',
} as const

/** One of `HUES`' names, or any colour as `#rrggbb`. @since 2.193 */
export type HueName = keyof typeof HUES

/** Whether `value` is a hue a card can carry: one of `HUES`' names or `#rrggbb`. @since 2.193 */
export const isHue = (value: string): boolean => Object.hasOwn(HUES, value) || /^#[0-9a-f]{6}$/i.test(value)

/**
 * A hue as drawn over every surface in `surfaces` (a card's panel and its selected panel-2), at `MARK_CONTRAST` on each:
 * a name resolves to its colour, then the colour is fitted to each surface in turn. @since 2.193
 */
export const hueOn = (hue: string, surfaces: readonly string[]): string => fitOnEvery(hexOfHue(hue), surfaces, MARK_CONTRAST)

/** The contrast text needs on its surface (WCAG 1.4.3), which every text tier of a theme reaches. @since 2.%NEXT:tower% */
export const TEXT_CONTRAST = 4.5

/**
 * What a worker's title in its colour is fitted to over its card's surfaces: `TEXT_CONTRAST` and headroom for what is
 * laid over those surfaces without being fitted to: a needs-you fill, up to 14% red when selected, which costs a bundled
 * theme's titles up to 0.16, and a wash, up to 0.08. `tool:contrast` measures the titles on the needs-you fills.
 */
const TITLE_CONTRAST = TEXT_CONTRAST + 0.3

/**
 * A hue as text drawn over every surface in `surfaces`, at `TEXT_CONTRAST` on each and on what lies over them: a worker's
 * title in its colour. @since 2.%NEXT:tower%
 */
export const hueTextOn = (hue: string, surfaces: readonly string[]): string => fitOnEvery(hexOfHue(hue), surfaces, TITLE_CONTRAST)

const fitOnEvery = (hex: string, surfaces: readonly string[], min: number): string => surfaces.reduce((colour, surface) => fitColour(colour, surface, min), hex)

const hexOfHue = (hue: string): string => (Object.hasOwn(HUES, hue) ? HUES[hue as HueName] : hue.toLowerCase())

/** The most chroma a wash takes, in OKLCH: enough to tell a hue, too little to read as a status colour. */
const WASH_CHROMA = 0.02

/**
 * A hue's wash as OKLCH channels, for a card to take over its own background: `h`, the hue's angle in degrees, and `c`, a
 * little of its chroma. The card keeps its background's lightness (`oklch(from <background> l c h)`), so its text keeps
 * the contrast it has without a wash whatever colour was picked. A colour with no hue gives no chroma. @since 2.193
 */
export const washOf = (hue: string): { h: number; c: number } => {
  const [, A, B] = toOklab(hexOfHue(hue))
  const h = (Math.atan2(B, A) * 180) / Math.PI
  return { h: Math.round((h + 360) % 360), c: Math.round(Math.min(Math.hypot(A, B) * 0.15, WASH_CHROMA) * 1000) / 1000 }
}

/** The three faces, each a font stack: `display` for headings and names, `ui` for text, `mono` for code. */
export const type = {
  display: "'Overpass', system-ui, sans-serif",
  ui: "'Atkinson Hyperlegible', system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, Menlo, monospace",
}

/**
 * The type scale: every size of text the renderers draw, as `--fs-<step>`, in rem. The root's font size is the
 * browser's text size times the viewer's `scale` (`tower.prefs`, set as `--scale`), so every size follows both.
 * Terminals and Tower 3D's canvas keep sizes of their own. At the browser's default: 11, 12, 13, 14, 16, 20 and 26 px.
 */
export const size = { xs: '.6875rem', s: '.75rem', m: '.8125rem', l: '.875rem', xl: '1rem', '2xl': '1.25rem', '3xl': '1.625rem' }

/**
 * The spacing scale, on a 4 px grid with 2 and 6 for the tightest places, as `--sp-<step>`: every padding, margin and
 * gap. In px: text grows with the type scale and the space around it stays.
 */
export const space = { '2xs': '2px', xs: '4px', s: '6px', m: '8px', l: '12px', xl: '16px', '2xl': '24px', '3xl': '32px' }

/** Corners: `radius` for panels and controls, `radiusS` for small marks (a key, a window), `radiusPill` for pills. */
export const shape = { radius: '4px', radiusS: '2px', radiusPill: '999px' }

/**
 * Controls: `control`, the least height and width of a small control, the 24 px target WCAG 2.5.8 asks for; a row of
 * controls shares it. `selectedFill` fills what is selected (a card, a row, a nav entry), wherever it is: selected is
 * a fill and focus a ring, so the two never share a mark. `selected`, once a ring marking the selected card or tab, is
 * `none` and read by nothing.
 */
export const controls = { control: '24px', selected: 'none', selectedFill: 'color-mix(in oklab, var(--ink) 7%, var(--card-surface))' }

/**
 * Colour roles, each a palette token by name, emitted as `--<role>: var(--<token>)`, so a role follows the scheme and
 * contrast its token does, and a theme re-points the role without touching the palette: `primary` fills the one
 * emphasized action, `onPrimary` is its text, `hover` fills what is under the pointer (rows, menu items).
 */
export const roles = { primary: 'ink', onPrimary: 'panel', hover: 'panel2' } as const satisfies Record<string, keyof (typeof palettes)[Scheme]>

/**
 * Character: the shape and type every renderer draws its parts in, for a theme to set. `radiusCard` rounds cards,
 * panels, popovers and dialogs, `radiusControl` buttons, fields, tabs and rows, `radiusPrimary` the one emphasized
 * action; `buttonPad` pads a button its place doesn't pad otherwise. A worker card is `cardSurface`, `cardHover` under
 * the pointer; `shadowCard` is a card's resting elevation, `shadowLift` raises one under the pointer and `shadowHead`
 * the heads of views (a worker's head, a shelf's, the greeting). Type comes in three roles, all in the display face:
 * headings and signs, in `heading`'s colour at `displayWeight`, in `headingCase`, tracked `headingTracking`; names
 * (callsigns) at `nameWeight`, tracked `nameTracking`; and labels (eyebrows, group heads, chips and pills, these in the
 * body face, which draws `labelWeight` as the nearest weight it has) at `labelWeight`, small, in `labelCase`, tracked `labelTracking`. The brand and the greeting draw at
 * `brandWeight`; the brand alone is set in `brandCase`, tracked `brandTracking`, the one place capitals are a voice.
 * Body text is tracked `bodyTracking` with lines `bodyLeading` high.
 *
 * A floor sign is a header row in `heading`: its project's colour fills only the badge of its number, `signBadge`
 * high. `signBar`, once an inset bar on its leading edge, is `0px` and read by nothing.
 *
 * Emphasis is a glow on what is active: a worker card glows `cardGlow` wide in `cardGlowMix` of its status colour,
 * `cardGlowHover` and its mix under the pointer, `cardGlowActive` and its mix when it is the selected worker; the main
 * pane glows `mainGlow` wide in `mainGlowMix` of the accent, `mainGlowActive` and its mix while focus is in it. A glow
 * is a blur and a percent, not a colour, for the reason the status ring is. Unset states take the resting glow, and
 * the resting glows are none.
 *
 * Elevation is how a renderer's frame stands on the wall: `sideSurface` fills the sidebar, and the rail beside it
 * stands on the same ground (`railSurface`, the sidebar's unless a theme sets it apart), `sideRule` divides it from
 * the main pane, and the main pane is `mainSurface`, set in by `mainInset` on every side, rounded `mainRadius`, raised
 * `mainShadow`; its foot (the shells' strip and their pane) is `dockSurface`, rounded as the pane is. What the pane
 * holds (a view's head and body, the shells) sits `mainPad` from its edges and above its foot, never rounder than that
 * gap, so at `0px` it runs to the pane's edges, its corners the pane's where they meet; the page lends it to the views
 * it holds as `--pane-pad`, which a view unlent reads as `var(--sp-xl)`. By default the
 * sidebar is a panel ruled off a bare main pane; a transparent sidebar and a panel main
 * pane, inset, rounded and raised, float the main pane over one ground. A worker card's status is its lamp and its
 * status word; its border is the line, and only a card that needs the user tints its border and its surface.
 * `statusEdge` and `statusRingMix`, once a stroke on its leading side and a status ring, are `0px` and `0%` and read by
 * nothing.
 * A `.tree`, a crew hung from its head, draws its trunk and elbows in `treeLine`, each elbow rounded `treeRadius`.
 */
export const character = {
  radiusCard: 'var(--radius)',
  radiusControl: 'var(--radius)',
  shadowCard: 'none',
  displayWeight: '800',
  headingCase: 'none',
  headingTracking: '0',
  nameTracking: '.04em',
  labelCase: 'none',
  labelTracking: '0',
  sideSurface: 'var(--panel)',
  railSurface: 'var(--side-surface)',
  sideRule: 'var(--line)',
  mainSurface: 'transparent',
  mainInset: '0px',
  mainRadius: '0px',
  mainShadow: 'none',
  mainPad: 'var(--sp-xl)',
  dockSurface: 'var(--panel)',
  statusEdge: '0px',
  statusRingMix: '0%',
  radiusPrimary: 'var(--radius-control)',
  buttonPad: 'var(--sp-xs) var(--sp-l)',
  cardSurface: 'var(--panel)',
  cardHover: 'var(--card-surface)',
  shadowLift: 'var(--shadow)',
  shadowHead: 'var(--shadow)',
  heading: 'var(--ink)',
  nameWeight: '650',
  labelWeight: 'var(--display-weight)',
  brandWeight: 'calc(var(--display-weight) + 100)',
  brandCase: 'uppercase',
  brandTracking: '.06em',
  bodyTracking: 'normal',
  bodyLeading: '1.45',
  signBar: '0px',
  signBadge: '22px',
  cardGlow: '0px',
  cardGlowMix: '0%',
  cardGlowHover: 'var(--card-glow)',
  cardGlowHoverMix: 'var(--card-glow-mix)',
  cardGlowActive: 'var(--card-glow)',
  cardGlowActiveMix: 'var(--card-glow-mix)',
  mainGlow: '0px',
  mainGlowMix: '0%',
  mainGlowActive: 'var(--main-glow)',
  mainGlowActiveMix: 'var(--main-glow-mix)',
  treeLine: 'color-mix(in oklab, var(--line-strong) 75%, transparent)',
  treeRadius: '7px',
}

/** Icon sizes, as `--icon-<step>`, in rem so they follow the text: `s` beside words, `m` alone in a control. */
export const iconSize = { s: '.75rem', m: '1rem' }

/** Overpass draws `·` with almost no advance, so it eats the space after it: the next face in the stack draws it. */
const OVERPASS_RANGE = 'U+0000-00B6, U+00B8-10FFFF'

/**
 * Overpass's own ascent and descent (88% and 38% of the em) leave its capitals 0.1 em above the middle of a line, where
 * Atkinson's sit on it. The same total, split so ascent less descent is the cap height (70%), centres a line of
 * capitals in its box, as signs, labels and callsigns are drawn.
 */
const OVERPASS_METRICS = 'ascent-override: 98%; descent-override: 28%; line-gap-override: 0%;'

/** Latin subsets of the @fontsource packages, served at `/fonts/<file>`. All three faces are SIL OFL. */
export const fonts: { family: string; weight: number; style: 'normal' | 'italic'; pkg: string; file: string; range?: string; metrics?: string }[] = [
  { family: 'Overpass', weight: 800, style: 'normal', pkg: 'overpass', file: 'overpass-latin-800-normal.woff2', range: OVERPASS_RANGE, metrics: OVERPASS_METRICS },
  { family: 'Overpass', weight: 900, style: 'normal', pkg: 'overpass', file: 'overpass-latin-900-normal.woff2', range: OVERPASS_RANGE, metrics: OVERPASS_METRICS },
  { family: 'Atkinson Hyperlegible', weight: 400, style: 'normal', pkg: 'atkinson-hyperlegible', file: 'atkinson-hyperlegible-latin-400-normal.woff2' },
  { family: 'Atkinson Hyperlegible', weight: 700, style: 'normal', pkg: 'atkinson-hyperlegible', file: 'atkinson-hyperlegible-latin-700-normal.woff2' },
  { family: 'Atkinson Hyperlegible', weight: 400, style: 'italic', pkg: 'atkinson-hyperlegible', file: 'atkinson-hyperlegible-latin-400-italic.woff2' },
  { family: 'Atkinson Hyperlegible', weight: 700, style: 'italic', pkg: 'atkinson-hyperlegible', file: 'atkinson-hyperlegible-latin-700-italic.woff2' },
  { family: 'JetBrains Mono', weight: 400, style: 'normal', pkg: 'jetbrains-mono', file: 'jetbrains-mono-latin-400-normal.woff2' },
  { family: 'JetBrains Mono', weight: 700, style: 'normal', pkg: 'jetbrains-mono', file: 'jetbrains-mono-latin-700-normal.woff2' },
  { family: 'JetBrains Mono', weight: 400, style: 'italic', pkg: 'jetbrains-mono', file: 'jetbrains-mono-latin-400-italic.woff2' },
]

const TERM_FG = '#e6e4dc'
const SELECTION = '#35708a80'

/**
 * The terminal's sixteen ANSI colours, warmed to sit beside paper, emitted as `--ansi-<name>` (`--ansi-bright-black`):
 * a page's terminal reads them as the page computes them, so a theme that sets them recolours its terminals.
 */
export const ansi = {
  black: '#2c3537',
  red: '#e5676b',
  green: '#8fc79a',
  yellow: '#e8b45a',
  blue: '#6aa6c4',
  magenta: '#c08fc9',
  cyan: '#6fc1bb',
  white: '#d8d4c8',
  brightBlack: '#7d8682',
  brightRed: '#f08a8c',
  brightGreen: '#a9d9b2',
  brightYellow: '#f2c879',
  brightBlue: '#8cc0da',
  brightMagenta: '#d4a9dc',
  brightCyan: '#93d6cf',
  brightWhite: '#f6f3ea',
}

export type Ansi = Record<keyof typeof ansi, string>

/**
 * An xterm.js `ITheme` on a surface: the terminal is a block of `enamel` with its text in `termFg` and its sixteen
 * colours `ansi`. A page's terminal reads all three as the page computes `--enamel`, `--term-fg` and `--ansi-*`.
 */
export const terminalThemeOn = ({ enamel, termFg, ansi }: { enamel: string; termFg: string; ansi: Ansi }) => ({
  ...ansi,
  selectionBackground: SELECTION,
  foreground: termFg,
  cursor: termFg,
  background: enamel,
  cursorAccent: enamel,
})

/** The terminal's theme in a scheme as the design defines it, for surfaces that read no CSS (a canvas). */
export const terminalTheme = (scheme: Scheme) => terminalThemeOn({ enamel: palettes[scheme].enamel, termFg: TERM_FG, ansi })

/**
 * The sky through the day, by the viewer's clock: the gradient top to horizon, the strength of the sun, how many
 * stars show and how many city windows are lit (0–1). Hours ascend from 0 to 24.
 */
const SKY = [
  { at: 0, top: '#04060d', mid: '#0c1430', horizon: '#2a2350', light: 1, stars: 1, windows: 0.5 },
  { at: 5.5, top: '#0b1230', mid: '#2a2f5c', horizon: '#7a4a6a', light: 1.1, stars: 0.7, windows: 0.45 },
  { at: 7, top: '#2e5c9a', mid: '#e6926a', horizon: '#ffc58a', light: 1.6, stars: 0, windows: 0.2 },
  { at: 12, top: '#3b7bd4', mid: '#7fb2ec', horizon: '#cfe3f5', light: 2, stars: 0, windows: 0.06 },
  { at: 17.5, top: '#355b9e', mid: '#d98a5b', horizon: '#ffb36b', light: 1.7, stars: 0, windows: 0.15 },
  { at: 19, top: '#1a2350', mid: '#5a3a6e', horizon: '#d0686a', light: 1.2, stars: 0.4, windows: 0.4 },
  { at: 20.5, top: '#04060d', mid: '#0c1430', horizon: '#2a2350', light: 1, stars: 1, windows: 0.5 },
  { at: 24, top: '#04060d', mid: '#0c1430', horizon: '#2a2350', light: 1, stars: 1, windows: 0.5 },
]

/** The colours of the sky at one time of day. */
export type Sky = Omit<(typeof SKY)[number], 'at'>

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

const mixHex = (a: string, b: string, k: number) => {
  const to = channels(b)
  return `#${channels(a).map((c, i) => Math.round(c + (to[i] - c) * k).toString(16).padStart(2, '0')).join('')}`
}

/** The sky at `hours` (0 ≤ hours < 24), between the two keyframes around it. */
export function skyAt(hours: number): Sky {
  const i = SKY.findIndex((key) => key.at > hours) - 1
  const [a, b] = [SKY[i], SKY[i + 1]]
  const k = (hours - a.at) / (b.at - a.at)
  const num = (n: 'light' | 'stars' | 'windows') => a[n] + (b[n] - a[n]) * k
  return {
    top: mixHex(a.top, b.top, k),
    mid: mixHex(a.mid, b.mid, k),
    horizon: mixHex(a.horizon, b.horizon, k),
    light: num('light'),
    stars: num('stars'),
    windows: num('windows'),
  }
}

/**
 * Rules for `selector` under reduced motion: the viewer's `data-motion` on the root (`tower.prefs`), or the system's
 * setting unless the viewer asked for full motion.
 */
export const reduced = (selector: string, rules: string) =>
  `:root[data-motion='reduce'] ${selector} { ${rules} }\n@media (prefers-reduced-motion: reduce) { :root:not([data-motion='full']) ${selector} { ${rules} } }`

/**
 * More contrast, asked by the viewer (`data-contrast` on the root) or the system: muted and faint text move toward
 * ink, what is never read takes faint's tone, and lines draw as strong as a field's edge.
 */
const moreContrast = (name: Scheme) => {
  const p = palettes[name]
  return { muted: mixOklab(p.muted, 40, p.ink), faint: mixOklab(p.faint, 40, p.ink), deco: p.faint, line: p.lineStrong }
}

const kebab = (name: string) => name.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`)

const variables = (tokens: Record<string, string>) => Object.entries(tokens).map(([name, value]) => `--${kebab(name)}: ${value};`).join('\n  ')

/**
 * How a document drawn in a frame looks like the page around it: `root`, its root element's attributes (the viewer's
 * appearance, `tower.prefs.attributes`), and `links`, the stylesheets it links: the design's tokens, then the renderer's
 * themes as this screen draws them (`tower.theme`), its choice of theme included. Drawn again on `onThemes`.
 */
export type FrameLook = { root: string; links: string }

/** The frame look of the page `tower` serves. */
export const frameLook = (tower: { prefs: { attributes(): string }; theme: { sheet(theme: string | null): string; get(): { drawn: string | null } } }): FrameLook => ({
  root: tower.prefs.attributes(),
  links: `<link rel="stylesheet" href="/design.css"><link rel="stylesheet" href="${tower.theme.sheet(tower.theme.get().drawn)}">`,
})

/** A rendered markdown document in a frame of its own (a shelf's file, a brief): the page links `/design.css` too. */
export const documentCss = `html { scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
body { margin: 0; background: var(--panel); color: var(--ink); font: var(--fs-xl)/1.65 var(--ui); -webkit-font-smoothing: antialiased; }
article { max-width: 860px; margin: 0 auto; padding: var(--sp-3xl) 36px 80px; overflow-wrap: break-word; }
@media (max-width: 559px) { article { padding-inline: 8px; } }
@media (max-width: 559px) and (pointer: coarse) { html { touch-action: pan-x pan-y; } }
h1, h2, h3 { color: var(--heading); font-family: var(--display); font-weight: var(--display-weight); line-height: 1.2; margin: 1.6em 0 .6em; } h1 { font-size: 1.8em; } h3 { font-size: 1.1em; }
h2 { font-size: 1.3em; border-bottom: 1px solid var(--line); padding-bottom: .3em; }
a { color: var(--accent); } li { margin: .2em 0; } article img { max-width: 100%; height: auto; } hr { border: 0; border-top: 1px solid var(--line); margin: 2em 0; }
code { font: .86em var(--mono); background: var(--panel-2); padding: .1em .35em; border-radius: var(--radius); }
pre { background: var(--enamel); color: var(--term-fg); border-radius: var(--radius); padding: var(--sp-l) var(--sp-xl); overflow: auto; } pre code { background: none; padding: 0; color: inherit; }
blockquote { margin: 0; padding: 0 1em; border-left: 2px solid var(--line); color: var(--muted); }
.table-scroll { max-width: 100%; overflow-x: auto; margin: 1em 0; } table { border-collapse: collapse; } th, td { border: 1px solid var(--line); padding: var(--sp-xs) var(--sp-l); } th { background: var(--panel-2); }`

/**
 * How a view fits the pane holding it, declared on the view's element: the pane lends how far its content sits from its
 * edges as `--pane-pad` (unlent, as in a dialog, `var(--sp-xl)`), and from it come `--fit-hair`, a border that vanishes
 * when flush, `--fit-inner`, a corner never rounder than the gap, and `--fit-outer`, a corner that takes the pane's
 * radius where it meets the pane. The class `.tower-fit` declares them; a view host gives it to every view it mounts.
 */
export const PANE_FIT = `--fit-pad: var(--pane-pad, var(--sp-xl)); --fit-hair: min(1px, var(--fit-pad)); --fit-inner: min(var(--radius-card), var(--fit-pad));
  --fit-outer: max(var(--fit-inner), calc(var(--main-radius) - var(--fit-pad)));`

/**
 * The look of an item list (`mountItemList`), from the design's tokens: the search box stays put, the rows scroll under
 * sticky month headings. Part of the components every page's `/design.css` carries; a document that doesn't link it, such
 * as a frame a renderer writes, loads it on its own.
 */
export const itemListCss = `
.item-group > tower-menu-area { display: block; }
.item-list { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.item-search { flex: none; display: flex; align-items: center; gap: var(--sp-xs); margin: var(--sp-s) var(--sp-m); padding: 0 var(--sp-m); min-height: var(--control);
  border: var(--fit-hair, 1px) solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); color: var(--faint); }
.item-search:focus-within { border-color: var(--accent); }
.item-search .icon { flex: none; width: var(--icon-m); height: var(--icon-m); }
.item-search input { flex: 1; min-width: 0; padding: var(--sp-xs) 0; border: none; outline: none; background: none; color: var(--ink); font: inherit; font-size: var(--fs-s); }
.item-search input::placeholder { color: var(--faint); }
.item-groups { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
.item-month { position: sticky; top: 0; z-index: 1; margin: 0; padding: var(--sp-s) var(--sp-m) var(--sp-2xs); background: var(--item-list-bg, var(--panel));
  color: var(--muted); font-size: var(--fs-xs); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.item-month span { margin-left: var(--sp-2xs); color: var(--faint); font-weight: 400; letter-spacing: 0; font-variant-numeric: tabular-nums; }
.item-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: var(--sp-s); align-items: baseline; width: 100%; min-height: var(--control);
  padding: var(--sp-xs) var(--sp-m); border: none; border-bottom: var(--fit-hair, 1px) solid var(--line); border-radius: 0; background: none;
  font: inherit; font-size: var(--fs-s); font-weight: 400; text-align: left; color: var(--ink); cursor: pointer; }
.item-row .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
.item-row .at { color: var(--faint); font: var(--fs-xs)/1.4 var(--mono); font-variant-numeric: tabular-nums; }
.item-row .line { grid-column: 1 / -1; color: var(--muted); font-size: var(--fs-xs); line-height: 1.4; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.item-row .meta { grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--faint); font: var(--fs-xs)/1.4 var(--mono); }
.item-row:hover { background: var(--hover); }
.item-row.sel { background: var(--selected-fill); }
.item-row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.item-empty { padding: var(--sp-m); color: var(--faint); font-style: italic; font-size: var(--fs-s); }
@media (pointer: coarse) { .item-row { padding-block: var(--sp-s); } .item-search { min-height: 44px; } }
`

/**
 * The components every renderer draws the same way, by class: an attention class (`needs`, `ready`, `working`,
 * `quiet`, `broken`, and `offered`, a policy's slot waiting to be started, its text tone its own colour) sets `--c`, the text colour on it, `--on`, and its tone as text on paper, `--c-text`; a lamp,
 * pill, chip and meter read them, and so does an `.sbadge`, what an extension says of a link it claimed, after the link
 * (`subjectBadgeHtml`): a glyph lamp in its tone as text, its words muted, in a document's frame; in a message the lamp alone (`subjectLampHtml`), its words a label of the message. A chip is a count: its lamp and its number on nothing, muted at zero. A floor sign
 * takes its project colour as `--p`, which fills its number and nothing else. A meter's `s` is a tick on its track.
 * Only `needs` fills or washes in red: a count of waits (`.chip.waits`), the one count that asks, keeps a ring, its lamp
 * in the loudest wait's attention; something new is drawn in `--accent`, a problem that waits on no one in `--broken-text`.
 * Only a needs lamp blinks, and a `watching` one breathes; with reduced motion (`reduced`), every animation runs once.
 * Buttons are quiet by default, text or an icon until hovered, as each renderer draws a bare one; two variants say more:
 * `.primary`, the one emphasized action of a surface, filled `--primary`, and `.secondary`, the other choices of a
 * dialog's footer, a bordered slab. A button's states, whatever the renderer's own look: pressed (`:active`) it sinks a pixel, held (`disabled` or
 * `aria-disabled`, which keeps it focusable) it fades, and busy (`aria-busy`, while what it asks is in flight:
 * `pressing` in `press.ts`) a bar sweeps along its foot in its text colour, which stays at full contrast.
 * An `.icon` (icons.ts) sits on the text beside it; an `.icon-btn` is a control that is only an icon, every close
 * included: at least `--control` square, quiet until hovered, then filled `--hover`, busy as a button is. A `.glyph` is an extension's SVG
 * (its inline `mask-image: url(…)`) drawn as a mask in the ink around it, so it follows the palette as the core's icons do. The url is
 * the element's own `mask-image`, not a custom property the shorthand reads: WebKit resolves a `url()` reached through a
 * variable again on every style recalc and paints the mask blank until it decodes, so the icon blinks whenever anything restyles the page.
 * `--glyph: url(…)` is still read, for markup written before `glyphHtml` drew the url inline; such a glyph keeps the blink.
 */
const COMPONENTS = `${itemListCss}
.tower-fit { ${PANE_FIT} }
.icon { width: var(--icon-s); height: var(--icon-s); flex: none; vertical-align: -.125em; }
.icon-btn { display: inline-grid; place-items: center; min-width: var(--control); min-height: var(--control); padding: 0; border: 1px solid transparent; border-radius: var(--radius-control);
  background: none; color: var(--muted); cursor: pointer; }
.icon-btn .icon { width: var(--icon-m); height: var(--icon-m); }
.icon-btn:hover { color: var(--ink); background: var(--hover); }
.icon-btn small { padding-inline: var(--sp-xs); font-size: var(--fs-xs); }
.glyph { display: inline-block; background: currentColor; mask-image: var(--glyph); mask-position: center; mask-size: contain; mask-repeat: no-repeat; }
.eyebrow { font: var(--label-weight) var(--fs-s)/1 var(--ui); letter-spacing: var(--label-tracking); text-transform: var(--label-case); color: var(--muted); }
.needs { --c: var(--needs); --on: var(--on-needs); --c-text: var(--needs-text); } .ready { --c: var(--ready); --on: var(--on-ready); --c-text: var(--ready-text); }
.working { --c: var(--working); --on: var(--on-working); --c-text: var(--working-text); }
.quiet { --c: var(--quiet); --on: var(--on-quiet); --c-text: var(--muted); } .offered { --c: var(--offered); --on: var(--on-offered); --c-text: var(--offered); } .broken { --c: var(--broken); --on: var(--on-broken); --c-text: var(--broken-text); }
.sbadge { color: var(--muted); font: var(--fs-s)/1.5 var(--ui); font-variant-numeric: tabular-nums; white-space: nowrap; }
.sbadge::before { content: '●'; margin-inline: var(--sp-xs) 3px; color: var(--c-text); font-size: 0.8em; }
.sbadge:empty::before { margin-inline-end: 0; }
.lamp { display: inline-block; width: 9px; height: 9px; border-radius: 50%; flex: none; background: var(--c); }
.needs .lamp, .lamp.needs { animation: blink 1.1s steps(2, jump-none) infinite; }
@keyframes blink { 50% { opacity: .25; } }
.watching .lamp, .lamp.watching { animation: breathe 2.8s ease-in-out infinite; }
@keyframes breathe { 50% { opacity: .35; } }
/* A tree: a list hung from the row above it, its head. From under the head a trunk runs down --tree-indent in from the
   list's edge, and a rounded elbow turns into each item --tree-y below the item's top, --tree-x wide; the trunk stops at
   the last item's elbow. A tree inside a tree draws its own trunk, the outer one running on past it to the items below.
   Lines are placed from an item's border box: an item says its left border's width (--tree-edge) and its top and
   bottom borders' (--tree-rim); --tree-style dashes its elbow, and --tree-branch, an image, the straight part of an
   elbow the trunk runs on past. An item draws with its ::before alone, leaving its ::after to the item: past an item
   the trunk is that box's left border, and the elbow off it is painted. */
.tree { --tree-edge: 0px; --tree-rim: 0px; position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--tree-gap); margin-left: var(--tree-indent); padding-left: var(--tree-x); }
.tree > * { position: relative; }
.tree::before, .tree > *::before, .tree > .tree::after { content: ''; position: absolute; border: 0 solid var(--tree-line); pointer-events: none; }
.tree::before { left: 0; top: calc(-1 * var(--tree-gap)); height: var(--tree-gap); border-left-width: 1px; }
.tree > :not(.tree)::before { left: calc(-1 * (var(--tree-x) + var(--tree-edge))); top: calc(-1 * var(--tree-rim)); width: var(--tree-x); }
.tree > :is(:last-child, :has(+ .tree:last-child))::before { height: var(--tree-y); border-style: var(--tree-style, solid); border-width: 0 0 1px 1px; border-bottom-left-radius: var(--tree-radius); }
.tree > :not(.tree, :last-child, :has(+ .tree:last-child))::before { bottom: calc(-1 * (var(--tree-gap) + var(--tree-rim))); border-left-width: 1px;
  background: radial-gradient(circle var(--tree-radius) at 100% 0, transparent calc(var(--tree-radius) - 1.25px), var(--tree-line) calc(var(--tree-radius) - .75px),
      var(--tree-line) calc(var(--tree-radius) - .25px), transparent calc(var(--tree-radius) + .25px)) 0 calc(var(--tree-y) - var(--tree-radius)) / var(--tree-radius) var(--tree-radius) no-repeat border-box,
    var(--tree-branch, linear-gradient(var(--tree-line), var(--tree-line))) var(--tree-radius) calc(var(--tree-y) - 1px) / calc(var(--tree-x) - var(--tree-radius)) 1px no-repeat border-box; }
.tree > .tree:not(:last-child)::after { left: calc(-1 * (var(--tree-indent) + var(--tree-x))); top: 0; bottom: calc(-1 * var(--tree-gap)); border-left-width: 1px; }
.pill { display: inline-flex; align-items: center; gap: var(--sp-s); padding: var(--sp-2xs) var(--sp-l) var(--sp-2xs) var(--sp-m); border-radius: var(--radius-pill); font-size: var(--fs-s); font-weight: var(--label-weight);
  white-space: nowrap; background: var(--c); color: var(--on); }
.pill .lamp { background: var(--on); }
.chip { display: inline-flex; align-items: center; gap: var(--sp-s); padding: var(--sp-2xs) var(--sp-xs); border-radius: var(--radius-pill); font-size: var(--fs-s); font-weight: var(--label-weight);
  background: none; color: var(--muted); white-space: nowrap; }
.chip b { font-variant-numeric: tabular-nums; }
.chip.some { color: var(--ink); }
.chip:not(.some) .lamp { animation: none; }
.chip.waits.some { padding-inline: var(--sp-s); box-shadow: inset 0 0 0 1.5px var(--line-strong); }
button.primary, button.primary:hover { background: var(--primary); color: var(--on-primary); border: 1px solid var(--primary); border-radius: var(--radius-primary); }
button.secondary { background: var(--panel-2); border: 1px solid var(--line); }
button.secondary:hover { background: var(--panel-2); border-color: var(--deco); }
button:active:not(:disabled, [aria-disabled='true'], [aria-busy='true']) { translate: 0 1px; }
button:is(:disabled, [aria-disabled='true']) { opacity: .45; cursor: not-allowed; }
button[aria-busy='true'], .icon-btn[aria-busy='true'] { position: relative; cursor: progress; }
button[aria-busy='true']::after, .icon-btn[aria-busy='true']::after { content: ''; position: absolute; left: 3px; right: 3px; bottom: 2px; height: 2px; border-radius: 1px;
  background: linear-gradient(90deg, transparent, currentColor, transparent) 0 0 / 50% 100% no-repeat; animation: busy 1s ease-in-out infinite; }
@keyframes busy { from { background-position: -100% 0; } to { background-position: 200% 0; } }
${['*', '::before', '::after'].map((target) => reduced(target, 'animation-iteration-count: 1 !important;')).join('\n')}
${reduced("button[aria-busy='true']::after, .icon-btn[aria-busy='true']::after", 'animation: none; background-size: 100% 100%;')}
.meter { position: relative; height: 6px; border-radius: var(--radius-pill); background: var(--sunk); }
.meter i { display: block; max-width: 100%; height: 100%; border-radius: inherit; background: var(--fill, var(--ink)); }
.meter s { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; border-radius: 1px; background: var(--ink); box-shadow: 0 0 0 1px var(--panel); }
.sign { --pp: var(--p, var(--deco)); display: flex; align-items: center; gap: var(--sp-m); padding: var(--sp-xs) var(--sp-xs) var(--sp-xs) 0; color: var(--heading); }
.sign .num { display: grid; place-items: center; min-width: var(--sign-badge); min-height: calc(var(--sign-badge) - 2px); padding: 0 var(--sp-xs); border-radius: var(--radius-s); background: var(--pp);
  color: var(--enamel); font: var(--fs-s)/1 var(--display); font-weight: calc(var(--display-weight) + 100); font-variant-numeric: tabular-nums; }
.sign .name { font: 700 var(--fs-l)/1 var(--display); text-transform: var(--heading-case); letter-spacing: var(--heading-tracking); white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; }
.spawn-form { --pp: var(--p, var(--accent)); --pe: color-mix(in oklab, var(--pp) var(--p-edge-mix), var(--ink)); display: grid; gap: var(--sp-l); width: min(760px, calc(100vw - 32px));
  max-height: calc(100vh - 48px); overflow: auto; padding: var(--sp-xl) var(--sp-2xl) var(--sp-l); box-sizing: border-box; color: var(--ink); font: var(--fs-l)/1.45 var(--ui); }
.spawn-form header { display: flex; align-items: center; gap: var(--sp-l); min-width: 0; }
.spawn-form h2 { flex: none; margin: 0; white-space: nowrap; color: var(--heading); font: var(--display-weight) var(--fs-xl)/1 var(--display); text-transform: var(--heading-case); letter-spacing: var(--heading-tracking); }
.spawn-form :is(.opened-on, .draft) { display: flex; align-items: baseline; min-width: 0; color: var(--muted); font-size: var(--fs-s); white-space: pre; }
.spawn-form :is(.opened-on, .draft) b { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--ink); }
.spawn-form header .close { flex: none; margin-left: auto; color: var(--muted); }
.spawn-form tower-composer .composer-text { min-height: 4lh; max-height: 50vh; }
.spawn-chips { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs) var(--sp-xs); min-width: 0; margin: calc(-1 * var(--sp-s)) 0 0 calc(-1 * var(--sp-s)); }
.spawn-chip { display: inline-flex; align-items: center; gap: var(--sp-s); min-width: 0; max-width: 100%; min-height: 28px; padding: 0 var(--sp-s); border: 1px solid transparent;
  border-radius: var(--radius-control); background: none; color: var(--ink); font: var(--fs-s)/1.2 var(--ui); cursor: pointer; }
.spawn-chip .ic { display: inline-grid; flex: none; color: var(--muted); }
.spawn-chip .ic .icon { width: var(--icon-m); height: var(--icon-m); }
.spawn-chip .v { white-space: nowrap; }
.spawn-chip .v.unset, .spawn-chip .d { color: var(--muted); }
.spawn-chip .d { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.spawn-chip .d.mono { font: var(--fs-xs)/1.2 var(--mono); font-variant-ligatures: none; }
.spawn-chip .why { color: var(--broken-text); font-weight: 700; white-space: nowrap; }
.spawn-chip .sign { padding: 0; gap: var(--sp-s); }
.spawn-chip .sign .name { font-size: var(--fs-s); }
.spawn-chip[data-chip="floor"] .unset { color: var(--ink); text-decoration: underline dotted; text-underline-offset: 3px; }
.spawn-chip.icon-only { justify-content: center; min-width: 28px; padding: 0; }
.spawn-chip:hover { background: var(--hover); }
.spawn-chip:hover :is(.ic, .d, .unset) { color: var(--ink); }
.spawn-chip[aria-expanded="true"] { background: var(--selected-fill); }
.spawn-chip[aria-expanded="true"]:has(.why) { background: var(--hover); }
.spawn-chip:focus-visible { outline: 2px solid var(--pe); outline-offset: 1px; }
@media (pointer: coarse) { .spawn-chip { min-height: 44px; padding: 0 var(--sp-m); } .spawn-chip.icon-only { min-width: 44px; } }
.spawn-form .topic { display: grid; gap: var(--sp-l); width: min(24rem, calc(100vw - 48px)); padding: var(--sp-xs); font-size: var(--fs-m); }
.spawn-form [data-presentation="sheet"] .topic { width: auto; padding: 0 var(--sp-l) var(--sp-l); }
.spawn-form [data-presentation="sheet"] .solo { display: none; }
.spawn-form .floor-list { max-height: min(60vh, 24rem); }
.spawn-form fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.spawn-form legend { padding: 0; margin-bottom: var(--sp-m); }
.spawn-form .lbl { display: flex; align-items: baseline; gap: var(--sp-m); }
.spawn-form .lbl .hint { font: 400 var(--fs-s)/1 var(--ui); color: var(--faint); cursor: help; }
.spawn-form .lbl .hint:hover, .spawn-form .lbl .hint:focus-visible { color: var(--muted); }
.spawn-form .topic :is(input:not([type=radio], [type=search]), select) { width: 100%; font: inherit; color: var(--ink); background: var(--panel-2);
  border: 1px solid var(--line-strong); border-radius: var(--radius-control); padding: var(--sp-m); min-width: 0; box-sizing: border-box; }
.spawn-form .topic :is(input:not([type=radio], [type=search]), select):focus-visible { outline: 2px solid var(--pe); outline-offset: -1px; }
@media (pointer: coarse) { .spawn-form .topic :is(input:not([type=radio], [type=search]), select) { min-height: 44px; font-size: max(16px, 1em); } .spawn-form :is(.choice, .pick) { min-height: 44px; } }
.spawn-form tower-combobox { --ui-ring: var(--pe); --ui-placeholder: var(--faint); }
.spawn-form input[type=radio]:focus-visible { outline: 2px solid var(--pe); outline-offset: 2px; border-radius: 50%; }
.spawn-form ::placeholder { color: var(--faint); font-style: italic; }
.spawn-form input[aria-invalid="true"] { border-color: var(--broken-text); }
.spawn-form .topic input[aria-invalid="true"]:focus-visible { outline-offset: 2px; }
.spawn-form .where { display: grid; gap: var(--sp-s); }
.spawn-form .choice { display: grid; grid-template-columns: auto 1fr auto; column-gap: var(--sp-l); row-gap: var(--sp-2xs); align-items: baseline; padding: var(--sp-m) var(--sp-l);
  border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); cursor: pointer; transition: border-color .15s ease-out, background .15s ease-out; }
.spawn-form .choice:hover { border-color: var(--deco); }
.spawn-form .choice small { grid-column: 2 / -1; color: var(--muted); font-size: var(--fs-s); }
.spawn-form .choice:has(:checked) { border-color: var(--line-strong); background: var(--selected-fill); }
.spawn-form .choice:has(:disabled) { opacity: .55; cursor: default; }
.spawn-form .choice:has(:disabled) .aside { font: 400 var(--fs-xs)/1.3 var(--ui); text-transform: none; letter-spacing: 0; }
.spawn-form input[type=radio] { accent-color: var(--pp); margin: 0; translate: 0 2px; }
.spawn-form .fields { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-l); }
.spawn-form .fields :is(label, .field) { display: grid; gap: var(--sp-s); }
.spawn-form .fields .wide { grid-column: 1 / -1; }
.spawn-form [data-presentation="sheet"] .fields { grid-template-columns: minmax(0, 1fr); }
@media (max-width: 480px) { .spawn-form .fields { grid-template-columns: minmax(0, 1fr); } }
.spawn-form .why { color: var(--broken-text); font-size: var(--fs-s); }
.spawn-form .why:empty { display: none; }
.spawn-form .fields .provider { display: contents; }
.spawn-form .fields .note { color: var(--muted); font-size: var(--fs-s); margin-top: calc(-1 * var(--sp-s)); }
.spawn-form .fields .note:empty { display: none; }
.spawn-form .picks { display: grid; gap: var(--sp-xs); }
.spawn-form .pick { display: flex; align-items: baseline; gap: var(--sp-l); padding: var(--sp-s) var(--sp-l); border-radius: var(--radius-control); cursor: pointer; }
.spawn-form .pick:hover { background: var(--hover); }
.spawn-form .pick:has(:checked) { background: var(--selected-fill); }
.spawn-form .pick span { color: var(--muted); font-size: var(--fs-s); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.spawn-form .pick .st { margin-left: auto; }
.spawn-form .pick .st.at-risk, .spawn-form .pick .st.unread { color: var(--broken-text); }
.spawn-form .pick .st.live { color: var(--working-text); }
.spawn-form .if-new, .spawn-form .if-worktree, .spawn-form .if-main { display: none; }
.spawn-form:has([name=where][value=new]:checked) .if-new, .spawn-form:has([name=where][value=worktree]:checked) .if-worktree,
  .spawn-form:has([name=where][value=main]:checked) .if-main { display: grid; }
.attach { display: flex; align-items: center; gap: var(--sp-m); min-width: 0; color: var(--muted); font-size: var(--fs-s); }
.attach-btn { flex: none; display: inline-flex; align-items: center; gap: var(--sp-xs); }
.attach-btn .icon { width: var(--icon-m); height: var(--icon-m); }
.attach-status { min-width: 0; overflow-wrap: anywhere; }
.attach-status.refused { color: var(--broken-text); }
.spawn-form .attach-status { margin: 0; color: var(--muted); font-size: var(--fs-s); }
.spawn-form .attach-status.refused, .spawn-form .spawn-error { margin: 0; color: var(--broken-text); font-size: var(--fs-s); }
.spawn-form :is(.attach-status, .spawn-error):empty { display: none; }
/* The form's columns and summary line before its chips: served names a theme may still select, until 3.0. */
.spawn-form :is(.cols, .setup, .task, .summary) { display: none; }
`

/**
 * The cascade layers of a tower page, lowest first, declared before any of its CSS: the UI SDK's parts, vendored sheets
 * (xterm's), the design, the tower's elements, the renderer's own sheet, views' styles, then themes. A later layer wins
 * over an earlier one whatever its selectors weigh, and an `!important` in an earlier one over any in a later one, so a
 * theme can't undo what the tower sets `!important`: reduced motion, and `[hidden]`, which hides whatever display any
 * later rule gives the element. CSS in no layer wins over every layer.
 */
const LAYERS = '@layer ui-sdk, tower.vendor, tower.design, tower.elements, tower.page, tower.views, theme;'

/**
 * The stylesheet every tower page links first: the order of its cascade layers, the faces, and in the design's layer
 * every token as a `--` variable and the shared components. The scheme follows the system's appearance unless the page
 * sets `data-scheme` on its root element, and contrast and motion the system's settings unless it sets `data-contrast`
 * or `data-motion` (tower.js sets all three from `tower.prefs`).
 */
export function designCss(): string {
  const faces = fonts.map(
    ({ family, weight, style, file, range, metrics }) =>
      `@font-face { font-family: '${family}'; font-weight: ${weight}; font-style: ${style}; font-display: block; src: url(fonts/${file}) format('woff2');${range ? ` unicode-range: ${range};` : ''}${metrics ? ` ${metrics}` : ''} }`,
  )
  const mixes = Object.fromEntries(Object.entries(projectMix).map(([name, percent]) => [`p${name[0].toUpperCase()}${name.slice(1)}Mix`, `${percent}%`]))
  const roleVars = Object.fromEntries(Object.entries(roles).map(([role, token]) => [role, `var(--${kebab(token)})`]))
  const ansiVars = Object.fromEntries(Object.entries(ansi).map(([name, colour]) => [`ansi${name[0].toUpperCase()}${name.slice(1)}`, colour]))
  const shared = { ...type, ...shape, ...controls, termFg: TERM_FG, ...ansiVars, ...mixes, ...roleVars, ...character }
  const scheme = (name: Scheme) => `color-scheme: ${name};\n  ${variables(palettes[name])}`
  const [more, moreDark] = [variables(moreContrast('light')), variables(moreContrast('dark'))]
  const steps = (prefix: string, scale: Record<string, string>) => Object.entries(scale).map(([step, value]) => `--${prefix}-${step}: ${value};`).join('\n  ')
  return `${LAYERS}
${faces.join('\n')}
@layer tower.design {
:root {
  font-size: calc(100% * var(--scale, 1));
  ${variables(shared)}
  ${steps('fs', size)}
  ${steps('sp', space)}
  ${steps('icon', iconSize)}
  ${scheme('light')}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-scheme='light']) {
  ${scheme('dark')}
  }
}
:root[data-scheme='dark'] {
  ${scheme('dark')}
}
:root[data-contrast='more'] { ${more} }
@media (prefers-contrast: more) { :root { ${more} } }
@media (prefers-color-scheme: dark) { :root[data-contrast='more']:not([data-scheme='light']) { ${moreDark} } }
:root[data-contrast='more'][data-scheme='dark'] { ${moreDark} }
@media (prefers-contrast: more) and (prefers-color-scheme: dark) { :root:not([data-scheme='light']) { ${moreDark} } }
@media (prefers-contrast: more) { :root[data-scheme='dark'] { ${moreDark} } }
[hidden]:not([hidden='until-found']) { display: none !important; }
${COMPONENTS}
}`
}
