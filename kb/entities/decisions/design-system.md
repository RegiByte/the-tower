---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "One design system, served from one module",
  "summary": "Every renderer speaks one visual language, Wayfinding on paper, whose tokens, faces, terminal theme and sky live in src/shared/design.ts; colour is attention, computed on the board.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-03",
  "refs": [
    "hub/src/shared/design.ts",
    "hub/src/shared/design.ts#size",
    "hub/src/shared/design.ts#space",
    "hub/src/shared/design.ts#controls",
    "hub/src/shared/design.ts#iconSize",
    "hub/src/shared/design.ts#roles",
    "hub/src/shared/design.ts#character",
    "hub/src/shared/icons.ts#ICON",
    "hub/src/shared/icons.ts#withIcons",
    "hub/src/shared/design.ts#fonts",
    "hub/src/shared/design.ts#terminalTheme",
    "hub/src/shared/design.ts#terminalThemeOn",
    "hub/src/shared/design.ts#ansi",
    "hub/src/shared/term-view.ts",
    "hub/src/shared/theme-read.ts#perTheme",
    "hub/src/shared/design.ts#designCss",
    "hub/src/shared/design.ts#skyAt",
    "hub/src/shared/design.ts#documentCss",
    "hub/src/bridge/board.ts",
    "hub/src/tower/http-clients.ts#design",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/src/tower/tower.js",
    "hub/extensions/tower3d/renderer/src/outside.ts",
    "hub/extensions/tower3d/renderer/src/cards.ts#WORLD",
    "hub/extensions/tower3d/renderer/src/ui.ts",
    "hub/extensions/tower3d/renderer/src/toon.ts#loadFaces",
    "hub/src/shared/design.ts#projectTones",
    "hub/extensions/tower3d/renderer/src/sign.ts#paintSign",
    "hub/extensions/tower3d/renderer/src/palette.ts#floorPalette",
    "hub/scripts/contrast.ts",
    "hub/scripts/tells.ts",
    "hub/examples/extensions/tower-design/skills/design/SKILL.md"
  ]
}
---
**Problem.** The tower page and Tower 3D looked generic and unlike each other, every status colour equally loud,
and each renderer defined its colours on its own.

**Why.** The tower is used all day: it should be calm to look at for hours, and one language for every renderer
grows as components are added.

**How.** Direction *Wayfinding* warmed with paper tones: paper and ink chrome, floors as signs with the project as
a transit-line band, Overpass for signage, Atkinson Hyperlegible for text, JetBrains Mono for terminals, and a
terminal that is a block of the ink colour.
- [`design.ts`](ref:hub/src/shared/design.ts) holds every token as plain data, plus the xterm theme
  ([`terminalThemeOn`](ref:hub/src/shared/design.ts#terminalThemeOn): the sixteen colours of [`ansi`](ref:hub/src/shared/design.ts#ansi) on a surface of `enamel` with
  text in `termFg`), the faces and the sky through the day
  ([`skyAt`](ref:hub/src/shared/design.ts#skyAt)). It imports nothing, so it runs in Node, in the browser and in
  Tower 3D's bundle.
- The tower serves it three ways ([`design`](ref:hub/src/tower/http-clients.ts#design)): `/design.css`
  ([`designCss`](ref:hub/src/shared/design.ts#designCss): the order of a page's cascade layers ([[cascade-layers]]),
  then faces, and in the design's layer the `--` variables and the shared components, among
  them the attention classes, every button's pressed, held and busy states, [[press-feedback]], and `.tower-fit`, the
  pane fit's four `--fit-*` variables ([`PANE_FIT`](ref:hub/src/shared/design.ts#PANE_FIT)), which the view host
  gives every view it mounts ([`mountView`](ref:hub/src/shared/view-host.ts)), so no view misses them), `design.ts`
  and `/fonts/<file>` from the `@fontsource` packages. All three answer any origin: a framed shelf page has an
  opaque origin, and fonts and modules load only with CORS.
- **Colour is attention.** Each board card carries `attention` (`needs | ready | working | quiet | broken`),
  derived in the bridge ([`board`](ref:hub/src/bridge/board.ts)): needs is a screen or a question, ready an answer
  nobody has read yet ([[waiting-on-you]]), working is booting or at work, broken is failed or lost. Renderers colour
  by it and never derive it; the status word keeps the exact state, its words in `STATUS_NAME` and `ATTENTION_NAME`
  of `cards.ts`. Red is kept for what needs a hand: only a card that needs you washes, an answer ready is a calm
  green, something new is `accent`, a problem that waits on no one is `brokenText`. Only needs blinks, unless the viewer
  has waits flash ([[viewer-prefs]]); a `watching` lamp breathes ([[watching-status]]). Reduced motion and more
  contrast (the viewer's or the system's) are honoured by `design.css` ([[viewer-prefs]]).
- **Two schemes, one set of roles.** `palettes.light` (a soft parchment) and `palettes.dark` fill the same roles,
  `ink` for text and `enamel` for dark surfaces, so components never name a scheme. How the viewer's choice reaches
  pages, terminals and framed shelf pages is [[viewer-prefs]]. A page's terminal reads no palette: its view
  ([`term-view.ts`](ref:hub/src/shared/term-view.ts)) takes `--enamel`, `--term-fg` and the sixteen `--ansi-*` as the page's theme computes them,
  read once per theme for every terminal in the document ([`perTheme`](ref:hub/src/shared/theme-read.ts#perTheme)), again on a change of scheme, prefs or themes, so whatever sets the tokens (a scheme, more contrast, a theme)
  recolours it. A canvas, which reads no CSS, takes the scheme's
  ([`terminalTheme`](ref:hub/src/shared/design.ts#terminalTheme)).
- **Panels follow the scheme; the world doesn't.** Tower 3D's DOM chrome uses the shared components in the viewer's
  scheme. Everything drawn into the scene is a thing in the building and keeps one palette,
  [`WORLD`](ref:hub/extensions/tower3d/renderer/src/cards.ts#WORLD) = `palettes.light`: the world has its own light (the sky
  by the clock), and a lamp's colour means one thing whatever the panels show. Canvas text waits for the faces
  ([`loadFaces`](ref:hub/extensions/tower3d/renderer/src/toon.ts#loadFaces)). Text on an attention colour is a token too
  (`on*`), read by CSS and canvas alike; a rendered markdown document's style is
  [`documentCss`](ref:hub/src/shared/design.ts#documentCss), shared by every renderer's readers.
- **Project tones are mixed, never stored**: from the config colour in CSS (`color-mix` in oklab with ink or panel),
  and for canvas and WebGL by [`projectTones`](ref:hub/src/shared/design.ts#projectTones), the same mix in JS, so
  Tower 3D's signs ([`paintSign`](ref:hub/extensions/tower3d/renderer/src/sign.ts#paintSign)) are the page's sign in `WORLD`.
  A floor's colour names the floor in one place, the number on its sign: every `projectMix` is 0 (since API 2.112), so
  the sign is a header row in `heading`, its name, shelf and pinned commands in the page's own tones.
- **Diffs and code**: `added` and `removed` are text colours, with per-scheme washes behind a changed line, gutters
  behind its numbers and a deeper shade behind the words it changed ([[changes-view]]); code's syntax has its own
  `syn*` colours per scheme, which [[shared-panels]] maps highlight.js onto.
- **Contrast**: every pair the renderers draw reaches WCAG AA in both schemes (4.5:1 for text, 3:1 for a field's edge
  and a focus ring). The attention colours are fills, each with a text tone of its hue and a text on it; `deco` is
  for what is never read. Every pair is data in [`contrast.ts`](ref:hub/scripts/contrast.ts): `npm run tool:contrast`
  fails on one under AA, so a token change, or a new use of a token as text, is re-measured before it lands.
  Counts on `accent` use `panel` for text, the inverse of a link. The check measures this pair in every bundled
  page theme too, since a theme can give `primary` and `accent` opposite lightness.
  The design's rules, each with the anti-pattern it stops, are a skill a worker can be given, the example extension
  [`tower-design`](ref:hub/examples/extensions/tower-design/skills/design/SKILL.md), off unless the config names it.
  They are numbered for good, a new rule added at the end whatever its section, since reviews and designs name a rule
  by its number; the first of them, no bar down one side of a box, is checked in CI by [`tool:tells`](ref:hub/scripts/tells.ts),
  which fails on a side border wider than a quote's 2px rule in `--line` or an inset shadow offset sideways. Shifts are made in oklab, which keeps
  each hue.
- **Type, space and corners**: a type scale in rem ([`size`](ref:hub/src/shared/design.ts#size), `--fs-*`), so every
  panel follows the browser's text size times the viewer's Text size (terminals and Tower 3D's canvas keep their
  own); a spacing scale in px ([`space`](ref:hub/src/shared/design.ts#space), `--sp-*`), so text grows and the space
  around it stays; Overpass's ascent and descent overridden in its `@font-face` so capitals sit on the middle of a
  line; corner radii as tokens; italics as real faces.
- **Character as tokens**, for a theme to set ([`roles`](ref:hub/src/shared/design.ts#roles),
  [`character`](ref:hub/src/shared/design.ts#character)): colour roles that name a palette token (`--primary` and
  `--on-primary` for the one emphasized action, `--hover` for what is under the pointer), corners per kind of surface
  (`--radius-card`, `--radius-control`, `--radius-primary`) and a button's padding (`--button-pad`), a worker card's
  own surface (`--card-surface`, `--card-hover`) and elevation (`--shadow-card` at rest, `--shadow-lift` under the
  pointer, apart from `--shadow-head` for the heads of views), and type in three roles, each with its weight:
  headings and signs (`--heading` colour, `--display-weight`, `--heading-case`, `--heading-tracking`), names
  (callsigns, `--name-weight`, `--name-tracking`) and labels (`.eyebrow`, menu group labels, the heads of lists, chips
  and pills: small, `--label-weight`, `--label-case`, `--label-tracking`), one label style wherever a label is drawn,
  with the brand at `--brand-weight` and body text at `--body-tracking` and `--body-leading`; a floor sign's character
  (the emitted `--p-plate-mix`, `--p-plate-edge-mix` and `--p-plate-text-mix`, all `0%`, `--sign-bar`, `0px` and read
  by nothing, and its number's
  `--sign-badge`); the frame's elevation (the sidebar's
  `--side-surface` and `--side-rule`, the main pane's `--main-surface`, `--main-inset`, `--main-radius` and
  `--main-shadow`, so a theme can float the main pane over one ground, as Arc and Lobby do, with its foot, the
  shells' strip, in `--dock-surface` and rounded with it, and what it holds `--main-pad` from its sides and foot, `0px`
  running it edge to edge in a raised pane); and a worker card's status
  edge (`--status-edge` and `--status-ring-mix`, `0px` and `0%` and read by nothing since 2.112: a card's status is its
  lamp and word, and only a card that needs the user tints its border; once a percent of the status colour, since a colour
  token set on the root would resolve there, where no card's status is); and emphasis on what is active, a glow
  (`--card-glow`, its `-hover` and `-active` states, and `--main-glow` with its `-active` state while focus is in the
  main pane), each a blur and a percent of the card's status colour or the accent, by the same reasoning, drawn by a
  box of its own so it adds to the shadow under it; and the lines of a `.tree`, a crew hung from its head
  (`--tree-line`, `--tree-radius`). Each defaults to an existing token
  or a fixed value, so the stock look and every scheme keep their values; the sites read the tokens, never a literal.
- **Icons, controls and selection**: one SVG icon set ([`ICON`](ref:hub/src/shared/icons.ts#ICON)) in
  `currentColor`, hidden from assistive tech, the control naming itself; shared words keep their text marks
  (`⎇`, `❯`) for tooltips, notifications and the CLI, and a DOM renderer draws them as icons
  ([`withIcons`](ref:hub/src/shared/icons.ts#withIcons)). Two icon sizes in rem
  ([`iconSize`](ref:hub/src/shared/design.ts#iconSize)); one least control size
  ([`controls`](ref:hub/src/shared/design.ts#controls), `--control`, WCAG 2.5.8's target), `.icon-btn` for every
  close; one selected look for cards, rows, tabs and nav entries, `--selected-fill`, ink at 7% over the card's
  surface, so selected is a fill and focus a ring (`--selected`, once an inset ink ring, is `none`). No box draws a bar
  down one side, for status or selection: a box that must shout (the board error, a needs card) takes a full tinted
  border. Buttons are quiet by default, with `.primary` for a surface's one emphasized action and `.secondary` for a
  dialog footer's other choices; capitals are the brand's alone (`--brand-case`), labels and headings in sentence case
  by default. Tower
  3D's HTML panels draw the same icons ([`ui.ts`](ref:hub/extensions/tower3d/renderer/src/ui.ts)); what it paints into
  textures keeps its own text.

**Alternatives considered.**
- Other directions: Paper & Ink alone (noisy in dense lists), a game skin (trade dress), a warmer dark theme
  (still generic).
- Following the clock for the scheme: the UI would change under the user mid-session.
- Tower 3D's world following the scheme: every canvas label would repaint on a toggle, and a sign in the building
  would change with the viewer's OS appearance.
- Spacing in rem: the page would grow with the Text size like a zoom, which zoom already does.
- Fonts committed as woff2 files: the `@fontsource` packages pin versions and carry the OFL licences with no binaries
  in git.

**Impact.** A renderer or shelf page gets the look by linking `/design.css`, or importing `/lib/design.js` for data such
as the terminal theme and the sky. Tower 3D imports the same module as `/lib/design.js`; its floors keep large planes neutral and the
project colour on small things ([`floorPalette`](ref:hub/extensions/tower3d/renderer/src/palette.ts#floorPalette)).
