---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "A worker's colour: an extension's hue, fitted to each theme, a square or a lightness-pinned wash",
  "summary": "An extension may give a card one identity colour, a named preset or any #rrggbb, with a look (a square before the title, or that square and a pastel wash); every renderer fits it to its theme's surfaces at 3:1, lays the wash at the background's own lightness so text keeps its contrast, never washes a card that needs the user, and the page draws needs-you with a thicker border while washes show.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/src/shared/design.ts#fitColour",
    "hub/src/shared/design.ts#HUES",
    "hub/src/shared/design.ts#washOf",
    "hub/src/shared/hue.ts#hueOf",
    "hub/src/shared/hue.ts#washes",
    "hub/src/shared/hue.ts#washing",
    "hub/src/shared/hue-drawn.ts#drawnHue",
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
  `#rrggbb`. `look` is `swatch` (a square before the title) or `wash` (the square and a pastel wash over the card).
  [`hueOf`](ref:hub/src/shared/hue.ts#hueOf) reads it apart from the title's head, so a colour set on a worker with
  no title shows before its callsign.
- **Fitted per theme.** [`fitColour`](ref:hub/src/shared/design.ts#fitColour) keeps a colour's OKLCH hue and moves
  its lightness until it reaches 3:1 on every surface the square sits on (`--panel`, `--panel-2`, `--card-surface`,
  `--card-hover`, `--selected-fill`), the contrast a mark that isn't text needs. A colour that already reaches it is
  drawn as picked. [`drawnHue`](ref:hub/src/shared/hue-drawn.ts#drawnHue) reads the theme's tokens as painted pixels
  when it draws, so a token in any colour syntax, and a user's theme, fit like a bundled one; a translucent surface
  shows one of the others under it, so the square is fitted to the opaque ones. Renderers draw again when the scheme, the themes or the viewer's prefs change.
- **The wash keeps the background's lightness.** [`washOf`](ref:hub/src/shared/design.ts#washOf) gives the hue's
  angle and a little of its chroma (at most 0.02), and [`HUE_CSS`](ref:hub/src/shared/hue.ts#HUE_CSS) lays
  `oklch(from <background> l c h)` as an image over the background an element names in `--hue-under`, hovered and
  selected included. Text contrast then doesn't depend on the colour picked: measured over the ten names and four
  awkward picks, the wash costs text at most 0.08 in Default and Aqua, light and dark.
- **Needs you stays the loud one.** A card that needs the user never draws the wash
  ([`washes`](ref:hub/src/shared/hue.ts#washes)); its square stays. While any card washes
  ([`washing`](ref:hub/src/shared/hue.ts#washing)), the page draws every needs-you card with a 2px needs border.
  Unselected, it takes 10% red over its panel, the most red that keeps the red status word and faint text at 4.5:1 in
  every bundled theme, and louder than a wash at 0.02 chroma. Selected, it keeps its 14% fill, so selection stays a
  fill step.
- **Where it shows.** The page's sidebar card and the worker head (the card view, which Tower 3D's desk panel mounts)
  draw the square and the wash. The phone's Workers rows draw the square only, as list rows, and its worker header
  draws both. The worker card (`tower-worker-card`) draws the square.

**Alternatives considered.**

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
