---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Interaction quality is a requirement",
  "summary": "A control that replaces a native one keeps what the browser gave: keyboard, focus, touch, text composition, and a role and name assistive technology reads; it has a playground scene and passes tool:lib-ui in Chrome and WebKit before it lands.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-24",
  "refs": [
    "hub/PRINCIPLES.md",
    "hub/scripts/lib-ui-check.ts",
    "hub/renderers/playground/scenes.js#SCENES",
    "hub/src/lib-ui/combobox.ts#elements"
  ]
}
---
**Problem.** A native select, button or text field comes with keyboard handling, focus, touch, input-method
composition and accessibility semantics for free. A custom control that replaces it inherits the responsibility for
all of them, and the usual failure is a control that looks better and behaves worse: a menu the keyboard can't leave,
a field that loses composed text when the view redraws.

**Why.** The tower is used all day, often from the keyboard, and runs in more than one engine: Chrome, Safari and the
macOS app's WebKit, where input and event behavior differ and have broken before. A visually impressive control that
behaves unpredictably is a regression, not an improvement.

**How.**
- *Keep what the browser gave.* A control that stands in for a native one keeps its keyboard behavior, focus order
  and return, touch, text composition, and a role and name. The tower's elements get most of this from the UI SDK
  they wrap ([[tower-elements-wrap-the-sdk]]); a [combobox](ref:hub/src/lib-ui/combobox.ts#elements) keeps a form's keys
  as a native select would ([[tower-elements]]).
- *Checked where it runs.* Each element and shared behavior has a scene in the
  [playground](ref:hub/renderers/playground/scenes.js#SCENES), and [`tool:lib-ui`](ref:hub/scripts/lib-ui-check.ts)
  drives the scenes in Chrome and WebKit with the page redrawing underneath, so a control that loses focus or state
  in either engine fails before it lands.

**Alternatives considered.** *Native controls only*: they can't do what the tower needs (searchable selects, menus
with submenus, a markdown editor) and style poorly across engines. *Checking in one browser*: cheaper, and it misses
exactly the engine differences that broke input before.

**Impact.** A review asks of a new control what the native one did that it now owes, and for its scene and its
`tool:lib-ui` run in both engines. [[principles]] states it as a rule.
