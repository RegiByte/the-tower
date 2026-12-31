---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Every press is answered: busy controls, toasts with an action, undo by putting back",
  "summary": "A control that asks the tower something is aria-busy until the reply (pressing in press.ts), found again by its identity through redraws; every button's pressed, held and busy states are drawn by design.css; toasts stack, time out, pause under the pointer or focus and may carry one action (toasts.ts); sending one worker home offers Resume, and deleting a draft is done at once with an Undo that puts its file back under its id (collection/restore).",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-08",
  "refs": [
    "hub/src/shared/press.ts#pressing",
    "hub/renderers/page/dialogs.js#dialogs",
    "hub/src/shared/press.ts#identityOf",
    "hub/src/shared/press.ts#pressingAs",
    "hub/src/shared/press.ts#pressOf",
    "hub/src/shared/toasts.ts#toaster",
    "hub/src/shared/toasts.ts#sameToast",
    "hub/src/shared/toasts.ts#toastsCss",
    "hub/src/shared/send-home.ts#sendHome",
    "hub/src/shared/design.ts#designCss",
    "hub/extensions/drafts/client/drafts.ts#discard",
    "hub/extensions/drafts/client/drafts.ts#restore",
    "hub/src/collections.ts#restoreItem",
    "hub/src/shared/spawn-form.ts#spawnFormHtml",
    "hub/src/views/card.ts#mount",
    "hub/src/shared/spawn.ts#spawnHandlers",
    "hub/extensions/tower3d/renderer/src/hud.ts#answered",
    "hub/extensions/tower3d/renderer/src/ui.ts#askingButton",
    "hub/src/shared/ask.ts#ask",
    "hub/src/shared/duty.ts#sendHomeAsk"
  ]
}
---
**Problem.** Presses went unanswered: buttons had no pressed, held or in-flight look, verbs stayed live while their
request ran (a double press hired two reviewers), a toast was one line the next overwrote, a worker sent home was
three clicks from its Resume, and a deleted draft could not be taken back.

**Why.** A press with no answer gets pressed again, and every renderer meets the same moments, so the answers are
shared code ([[agents-have-every-capability]], [[renderer-is-disposable]]): a renderer written from scratch imports
them.

**How.**
- [`pressing(control, request)`](ref:hub/src/shared/press.ts#pressing) keeps every control of the same identity
  `aria-busy` until the request settles, and ignores a press of a busy one. The identity is the tag and the
  attributes naming what the control does ([`identityOf`](ref:hub/src/shared/press.ts#identityOf)), so a button a
  board redraw replaces, or the same call drawn elsewhere, is busy alike. A button a morph keeps loses the mark its
  new html lacks ([[renderer-shared-modules]]), so the mark is put back after an attribute change as after a redraw, written only where
  it is missing so its own write ends there. A control that names nothing fails loudly,
  since it would mark every button of its tag. Its core is
  [`pressingAs(press, request)`](ref:hub/src/shared/press.ts#pressingAs), keyed by a `Press`: a key naming what is
  asked and the selector of what is drawn busy; `pressing` runs it over the control's own
  ([`pressOf`](ref:hub/src/shared/press.ts#pressOf)). A press that is no control's, a subject menu's line, names its
  own.
- The new-worker form ([`spawnFormHtml`](ref:hub/src/shared/spawn-form.ts#spawnFormHtml)) stays open while Start is busy,
  closes on a new worker and shows a refusal in its own alert line with the prompt still in place, so a prompt a
  worker already has is never kept as a draft. Starting is a state of its machine
  ([`spawnHandlers`](ref:hub/src/shared/spawn.ts#spawnHandlers)), and the composer's `disabled` is drawn from it; a start
  that fails after the browser closed the form anyway (a second Esc) opens it again on its error.
- [`designCss`](ref:hub/src/shared/design.ts#designCss) draws every button's states whatever the renderer's look:
  pressed, held (`disabled` or `aria-disabled`, which stays focusable) and busy, still under reduced motion; an
  `.icon-btn` drawn inside another control (a command's glyph in a shown tab) is busy as a button is.
- [`toaster(element)`](ref:hub/src/shared/toasts.ts#toaster) makes an element a polite live region of stacked toasts
  that time out, pause while the pointer or focus is on them, and may carry one action that closes its toast and
  runs. A toast told again while it shows ([`sameToast`](ref:hub/src/shared/toasts.ts#sameToast)) moves to the end
  and counts the times. Its look, [`toastsCss`](ref:hub/src/shared/toasts.ts#toastsCss), draws the action's button
  too where a renderer has no button style (at no specificity, so a renderer's own button rule draws over it). On a narrow screen (600 px or less) a toast with an action's button puts its words on a row of their own, its buttons below. Tower 3D draws its toasts through it too. A notice
  ([`noticer`](ref:hub/src/shared/toasts.ts#noticer), since 1.128) stands in the same stack, above the toasts that
  leave, until whoever opened it closes it: what goes on after a press (narration, with Stop), its action run without
  closing it. A closable notice ([`closableNoticer`](ref:hub/src/shared/toasts.ts#closableNoticer), since 1.144) also
  ends in a × its reader closes it with, as the tower page's offer to reload a stale page ([[stale-page]]).
- Send home still asks, saying what it costs ([`sendHomeAsk`](ref:hub/src/shared/duty.ts#sendHomeAsk)): a turn in
  flight is lost. A worker sent home alone gets a toast offering Resume: the card's own `resume` call, read when
  pressed from the board or its floor's archive ([[board-archive]]), so no renderer builds a call.
- Deleting a draft is done at once, and its toast offers Undo. `discard` answers the id and text it deleted, and
  [`restore`](ref:hub/extensions/drafts/client/drafts.ts#restore) puts the file back under its own id through `collection/restore`
  ([`restoreItem`](ref:hub/src/collections.ts#restoreItem)), so its tag, its place and its name are what they were.
  The id is claimed with an exclusive create: a restore never overwrites, and an id taken again is refused.
- The tower page asks in a dialog of its own, drawn from the design's tokens, never the browser's `confirm()`
  ([`dialogs`](ref:hub/renderers/page/dialogs.js#dialogs)), its go-ahead button named for the verb.
- Tower 3D's panels ask in the library's dialog ([`ask`](ref:hub/src/shared/ask.ts#ask), `/lib/chrome.js`), the same
  one the page opens, found by its mark. Send home and destructive extension actions ask in their shared flows. A panel button with a fixed question carries its question and go-ahead verb as it was drawn
  ([`askingButton`](ref:hub/extensions/tower3d/renderer/src/ui.ts#askingButton)), and each panel's press asks it before
  anything else runs ([`answered`](ref:hub/extensions/tower3d/renderer/src/hud.ts#answered)), so no verb can skip it. While
  the dialog is open the building takes no key, and its Escape stays in the page: framed, the tower would hear it and
  go home. Verbs in the world still run on a hold ([[verb-prompts]]): a dialog would take the pointer out of the world.

**Alternatives considered.**
- *Undo as `collection/create` with the same text*: a new id, so a new tag and place; the draft comes back a copy.
- *A delete held back for the toast's lifetime*: the file stays on disk and on the board, and every other renderer
  shows it while this one shows it gone.
- *`collection/write` recreating a missing item*: it refuses on purpose, so an editor's late autosave never brings
  back a draft deleted elsewhere. Putting back is its own verb.
- *`disabled` while in flight*: the focused button loses focus, and the keyboard lands at the page's start.
- *Toasts in `tower.js`*: tower.js is the API's client; how a renderer tells things is a served module it may skip.

**Impact.** `pressing` and the toaster are library names every renderer may import (`/lib/view.js`, `/lib/chrome.js`), and `collection/restore` is a
verb.
