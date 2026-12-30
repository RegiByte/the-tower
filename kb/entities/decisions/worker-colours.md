---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "A worker's colour: an extension's hue, fitted to each theme, its title's colour or that and a lightness-pinned wash",
  "summary": "An extension may give a card one identity colour, a named preset or any #rrggbb, with a look (the title in the colour, or that and a pastel wash); every renderer fits it to its theme's surfaces at 4.5:1 as text, lays the wash at the background's own lightness so text keeps its contrast, never washes a card that needs the user, and the page draws needs-you with a thicker border while washes show.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/src/shared/design.ts#fitColour",
    "hub/src/shared/design.ts#hueTextOn",
    "hub/src/shared/hue-drawn.ts#drawnHueText",
    "hub/scripts/contrast.ts",
    "hub/src/shared/design.ts#HUES",
    "hub/src/shared/design.ts#washOf",
    "hub/src/shared/hue.ts#hueOf",
    "hub/src/shared/hue.ts#headHueOf",
    "hub/src/shared/hue.ts#washes",
    "hub/src/shared/hue.ts#washing",
    "hub/src/shared/hue-drawn.ts#drawnHue",
    "hub/src/shared/theme-read.ts#perTheme",
    "hub/src/shared/hue.ts#HUE_CSS",
    "hub/src/bridge/folds.ts#foldBoard",
    "hub/src/views/card.ts",
    "hub/renderers/page/sidebar.js#workerRowHtml",
    "hub/extensions/phone/renderer/workers.js#workerRowHtml",
    "hub/src/lib-ui/worker-card.ts"
  ],
  "links": [
    { "to": "worker-titles", "verb": "uses", "carries": "a colour picked from the title an extension reads through wants, or the opening line of the first prompt" },
    { "to": "design-system", "verb": "follows", "carries": "identity colour beside attention colour: fitted per theme, never louder than needs you" },
    { "to": "surface-parity", "verb": "follows", "carries": "one hue path drawn by the page, the phone, Tower 3D's panel and the worker card" },
    { "to": "extensions", "verb": "uses", "carries": "a card contribution kind, hue, one per card, the first in fold order" }
  ]
}
---
**Problem.** Users wanted to tell workers apart at a glance by colour ("PR lander" always teal). The board carried no
colour beyond the attention tones, so a user's worker hung CSS off an icon's URL. A colour also can't read on every
background: a pick that works on dark paper vanishes on light.

**Why.** Colour on the board means attention ([[design-system]]). An identity colour has to sit beside that without
competing with it: readable in every theme, and never louder than a card that needs the user.

**How.**

- **A contribution.** A fold may add `hue`, `{ hue, look }`, to a card: one per card, the first extension's in fold
  order. `hue` is one of ten names, each a preset `#rrggbb` ([`HUES`](ref:hub/src/shared/design.ts#HUES)), or any
  `#rrggbb`. `look` is `title` (the title drawn in the colour) or `wash` (that and a pastel wash over the card).
  `swatch`, a square before the title, is read as `title` until 3.0, when it goes.
  [`hueOf`](ref:hub/src/shared/hue.ts#hueOf) reads it apart from the title's head, so a colour set on a worker with
  no title colours its callsign.
- **Fitted per theme.** [`fitColour`](ref:hub/src/shared/design.ts#fitColour) keeps a colour's OKLCH hue and moves
  its lightness until it reaches a contrast on every surface a card sits on (`--panel`, `--panel-2`, `--card-surface`,
  `--card-hover`, `--selected-fill`): 4.5:1 for the title, which is text, with 0.3 of headroom for a needs-you fill and a
  wash laid over those surfaces ([`hueTextOn`](ref:hub/src/shared/design.ts#hueTextOn)), 3:1 for a mark (`hueOn`). A colour that already reaches it
  is drawn as picked. [`drawnHueText`](ref:hub/src/shared/hue-drawn.ts#drawnHueText) and
  [`drawnHue`](ref:hub/src/shared/hue-drawn.ts#drawnHue) read the theme's tokens as painted pixels, once per theme
  ([`perTheme`](ref:hub/src/shared/theme-read.ts#perTheme)), so a token in any colour syntax, and a user's theme, fit like a bundled one; a translucent surface shows one of the others
  under it, so the colour is fitted to the opaque ones. `tool:contrast` fits the ten names to every bundled theme's
  card surfaces and measures each, and the needs-you fills over them. Renderers draw again when the scheme, the themes or the viewer's prefs change.
- **The wash keeps the background's lightness.** [`washOf`](ref:hub/src/shared/design.ts#washOf) gives the hue's
  angle and a little of its chroma (at most 0.02), and [`HUE_CSS`](ref:hub/src/shared/hue.ts#HUE_CSS) lays
  `oklch(from <background> l c h)` as an image over the background an element names in `--hue-under`, hovered and
  selected included. Text contrast then doesn't depend on the colour picked: measured over the ten names and four
  awkward picks, the wash costs text at most 0.08 in Default and Aqua, light and dark.
- **Needs you stays the loud one.** A card that needs the user never draws the wash
  ([`washes`](ref:hub/src/shared/hue.ts#washes)); its title keeps its colour. While any card washes
  ([`washing`](ref:hub/src/shared/hue.ts#washing)), the page draws every needs-you card with a 2px needs border.
  Unselected, it takes 10% red over its panel, the most red that keeps the red status word and faint text at 4.5:1 in
  every bundled theme, and louder than a wash at 0.02 chroma. Selected, it keeps its 14% fill, so selection stays a
  fill step.
- **The title carries the colour, not a dot.** A dot beside a worker's name is its status lamp, so a square beside it
  read as a second status. The title (the callsign on a card with no title) is drawn in the colour, which needs no
  room and no legend.
- **The head is left alone unless asked.** The colour is for telling workers apart in a list. A worker's head (its
  header: the page's card view, which Tower 3D's desk mounts, and the phone's worker header) is one worker on screen,
  with nothing to tell it from, so it stays the theme's unless the hue says `head: true`
  ([`headHueOf`](ref:hub/src/shared/hue.ts#headHueOf)), which an extension sets from a setting.
- **Where it shows.** The page's sidebar card draws the coloured title and the wash. The phone's Workers rows draw the
  coloured title only, as list rows. The worker card (`tower-worker-card`) draws the coloured title. The worker head,
  on the page and the phone, draws the coloured title and the wash only with `head`.

**Alternatives considered.**

- *A coloured head by default, turned off by a setting.* Most users, the first among them, don't want the head
  coloured; a default that most turn off is the wrong default.
- *A square before the title (the first look).* Beside the status lamp it read as a second status dot.
- *Keeping the square as a third look.* It is the same confusion for whoever picks it, and one more look for every
  renderer to draw.
- *A colour per theme.* Whoever sets a colour from the command line can't know which themes the user runs.
- *Ten tokens per theme for the names.* Theme authors would have more to keep up, and a hand-picked `#rrggbb` would
  still need fitting. Names are presets that go through the same fit.
- *A wash mixed in at a fixed percentage.* A bright pick moved the background's lightness and pulled muted and faint
  text below 4.5:1 on a selected card.
- *A fuller needs-you fill (16%, 22% selected).* It put the red status word at 3.9:1 in Default dark.
- *The same 10% on a selected needs card, or 10% over the selected fill.* The first loses which card is open; the
  second drops the red status word to 3.9:1 in Default dark. The selected fill itself already leaves faint text below
  4.5:1 there, a token problem of its own.
- *A ring to mark a selected needs card.* A ring reads as keyboard focus. Selection is a fill.
- *Unique colours handed out and stored.* Uniqueness needs stored state. Colours picked from a title's words collide
  sometimes. Setting one by hand, or pinning a title to a colour in the extension's settings, is the way out.

**Impact.** One more contribution kind, `hue`, which renderers learn and regions hold. `/lib/design.js` gains
`fitColour`, `contrastOf`, `hueOn`, `HUES`, `isHue` and `washOf`; `/lib/cards.js` gains the hue helpers. A card's
states on the page set `--hue-under` and its background colour, never the `background` shorthand, so anything layered
over a card survives hover and selection. The `colors` extension in tower-commons is the first to set a hue. It wants
`titles`, so a colour set by hand survives Titles off.
