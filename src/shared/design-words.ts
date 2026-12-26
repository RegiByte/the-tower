/**
 * What each design token is for, in words, by what the docs group them under: the tokens of one entry are read
 * together. `npm test` holds it to the custom properties `/design.css` sets on the root, and writes the docs' tables
 * from it (`docs/extending/library.md`).
 */
export type TokenWords = { tokens: string[]; sets: string }

/** The palette: a value per scheme, and another in more contrast. */
export const PALETTE_WORDS: TokenWords[] = [
  { tokens: ['wall'], sets: "the page's ground, behind every panel" },
  { tokens: ['panel'], sets: 'the surface of panels, cards and popovers' },
  { tokens: ['panel-2'], sets: 'a surface on a panel: buttons, chips, what is under the pointer' },
  { tokens: ['sunk'], sets: 'a surface set into a panel: a well, a field' },
  { tokens: ['line'], sets: 'a divider' },
  { tokens: ['line-strong'], sets: "a form field's edge, 3:1 on `--panel`" },
  { tokens: ['p-edge-mix'], sets: "how much of a floor's colour, the rest ink, marks its focus ring and selected edge" },
  { tokens: ['ink'], sets: 'text' },
  { tokens: ['muted'], sets: 'text that matters less' },
  { tokens: ['faint'], sets: 'the faintest readable text' },
  { tokens: ['deco'], sets: 'what is never read: carets, an edge under the pointer' },
  { tokens: ['accent'], sets: 'links, focus rings and what is picked' },
  { tokens: ['enamel'], sets: "a terminal's background" },
  { tokens: ['enamel-2'], sets: 'a surface on `--enamel`' },
  { tokens: ['needs', 'offered', 'ready', 'working', 'quiet', 'broken'], sets: "a worker's attention (`card.attention`), as a fill" },
  { tokens: ['needs-text', 'ready-text', 'working-text', 'broken-text'], sets: 'the same hues readable as text on `--panel` and `--wall`' },
  { tokens: ['on-needs', 'on-offered', 'on-ready', 'on-working', 'on-quiet', 'on-broken'], sets: 'text on each of those fills' },
  { tokens: ['added', 'removed'], sets: "a diff's added and removed lines, as text and marks" },
  { tokens: ['added-wash', 'removed-wash'], sets: 'behind an added or removed line of code' },
  { tokens: ['added-gutter', 'removed-gutter'], sets: 'behind its line numbers' },
  { tokens: ['added-word', 'removed-word'], sets: 'behind the words an edited line changed' },
  { tokens: ['syn-keyword', 'syn-string', 'syn-number', 'syn-comment', 'syn-title', 'syn-type', 'syn-attr', 'syn-regexp'], sets: "code's syntax" },
  { tokens: ['shadow'], sets: 'the elevation of what stands a little over the page' },
  { tokens: ['shadow-pop'], sets: 'the elevation of popovers and dialogs' },
  { tokens: ['backdrop'], sets: 'what covers the page behind a dialog' },
]

/** The faces, the scales and the terminal: one value in every scheme. */
export const SCALE_WORDS: TokenWords[] = [
  { tokens: ['display'], sets: 'the face of headings, signs and names' },
  { tokens: ['ui'], sets: 'the face of text' },
  { tokens: ['mono'], sets: 'the face of code' },
  { tokens: ['fs-xs', 'fs-s', 'fs-m', 'fs-l', 'fs-xl', 'fs-2xl', 'fs-3xl'], sets: "text sizes, 11 to 26 px at the browser's default; they follow the viewer's `scale`" },
  { tokens: ['sp-2xs', 'sp-xs', 'sp-s', 'sp-m', 'sp-l', 'sp-xl', 'sp-2xl', 'sp-3xl'], sets: 'spacing: every padding, margin and gap' },
  { tokens: ['icon-s', 'icon-m'], sets: "an icon's size, beside small text and alone in a control" },
  { tokens: ['radius', 'radius-s', 'radius-pill'], sets: 'corners: the base every other follows, small marks, pills' },
  { tokens: ['control'], sets: 'the least height and width of a small control' },
  { tokens: ['selected-fill'], sets: 'the fill of what is selected: a card, a row, a tab, a nav entry; focus is a ring, never this (since 2.112)' },
  { tokens: ['selected'], sets: '`none`, read by nothing since 2.112: selected is `--selected-fill`' },
  { tokens: ['p-text-mix', 'p-wash-mix'], sets: "how much of a floor's colour is in its text and in its wash: `0%`, since a floor's colour names it only on its number (since 2.112)" },
  { tokens: ['term-fg'], sets: "a terminal's text" },
  { tokens: ['ansi-black', 'ansi-red', 'ansi-green', 'ansi-yellow', 'ansi-blue', 'ansi-magenta', 'ansi-cyan', 'ansi-white'], sets: "a terminal's ANSI colours" },
  { tokens: ['ansi-bright-black', 'ansi-bright-red', 'ansi-bright-green', 'ansi-bright-yellow', 'ansi-bright-blue', 'ansi-bright-magenta', 'ansi-bright-cyan', 'ansi-bright-white'], sets: 'the same, bright' },
]

/** Character: what a theme sets to reshape every renderer at once, each defaulting to another token or a fixed value. */
export const CHARACTER_WORDS: TokenWords[] = [
  { tokens: ['primary', 'on-primary'], sets: 'the fill of the one emphasized action (`button.primary`), and its text' },
  { tokens: ['hover'], sets: 'the fill under the pointer: rows, menu and palette items' },
  { tokens: ['radius-card'], sets: 'corners of cards, panels, popovers, dialogs, toasts and the terminal' },
  { tokens: ['radius-control'], sets: 'corners of buttons, fields, tabs, segments and rows' },
  { tokens: ['radius-primary'], sets: 'corners of `button.primary` (since 2.38)' },
  { tokens: ['button-pad'], sets: "a button's padding where its place sets none (since 2.38)" },
  { tokens: ['card-surface', 'card-hover'], sets: "a worker's card, at rest and under the pointer (since 2.38)" },
  { tokens: ['shadow-card'], sets: "a worker's card at rest" },
  { tokens: ['shadow-lift', 'shadow-head'], sets: "a worker's card under the pointer, and the heads of views (since 2.38)" },
  { tokens: ['heading'], sets: 'the colour of headings, signs, the brand and the greeting (since 2.38)' },
  { tokens: ['display-weight'], sets: "the display face's weight, a number (100 to 900): headings and signs" },
  { tokens: ['name-weight', 'label-weight', 'brand-weight'], sets: 'names, labels (chips and pills too), and the brand and the greeting, each a number (since 2.38)' },
  { tokens: ['heading-case', 'heading-tracking'], sets: 'headings and signs: sentence case by default, a theme may set capitals as its voice' },
  { tokens: ['brand-case', 'brand-tracking'], sets: 'the brand, the one place capitals are drawn by default (since 2.112)' },
  { tokens: ['name-tracking'], sets: 'names: callsigns wherever they are drawn' },
  { tokens: ['label-case', 'label-tracking'], sets: 'labels: `.eyebrow`, menu group labels, the heads of lists' },
  { tokens: ['body-tracking', 'body-leading'], sets: "the body text's letter-spacing and line height (since 2.38)" },
  { tokens: ['p-plate-mix', 'p-plate-edge-mix', 'p-plate-text-mix'], sets: "a floor sign: the percent of its project's colour in its plate, its edge and its name; `0%` since 2.112: the colour fills only the sign's number" },
  { tokens: ['sign-bar'], sets: '`0px`, read by nothing since 2.112: a sign is a header row with no bar' },
  { tokens: ['sign-badge'], sets: "the height of a floor sign's number badge (since 2.38)" },
  { tokens: ['side-surface', 'side-rule'], sets: "the sidebar's fill, and the rule between it and the main pane (since 2.34)" },
  { tokens: ['rail-surface'], sets: "the rail's fill: the sidebar's, so the two stand on one ground, a theme's gradient running unbroken across both; a theme that wants the rail apart sets it (since 2.114)" },
  { tokens: ['main-surface', 'main-inset', 'main-radius', 'main-shadow'], sets: "the main pane's fill, margin, corners and elevation: set in, rounded and raised over a transparent sidebar, it floats over one ground (since 2.34)" },
  { tokens: ['main-pad'], sets: 'how far what the main pane holds sits from its edges and above its foot, never rounder than that gap; lent to the views it holds as `--pane-pad` (`var(--sp-xl)` where nothing lends it) (since 2.41)' },
  { tokens: ['dock-surface'], sets: "the main pane's foot, the shells' strip and their pane, rounded as the pane is (since 2.38)" },
  { tokens: ['status-edge', 'status-ring-mix'], sets: "`0px` and `0%`, read by nothing since 2.112: a worker card's status is its lamp and word, and only a card that needs the user tints its border" },
  { tokens: ['card-glow', 'card-glow-mix'], sets: "a worker card's glow at rest: its blur, and the percent of its status colour (since 2.38)" },
  { tokens: ['card-glow-hover', 'card-glow-hover-mix', 'card-glow-active', 'card-glow-active-mix'], sets: "the same under the pointer, and on the selected worker's card (since 2.38)" },
  { tokens: ['main-glow', 'main-glow-mix', 'main-glow-active', 'main-glow-active-mix'], sets: "the main pane's glow, in the accent, at rest and while focus is in it (since 2.38)" },
  { tokens: ['tree-line', 'tree-radius'], sets: "a `.tree`'s lines, and the rounding of each elbow (since 2.40)" },
]
