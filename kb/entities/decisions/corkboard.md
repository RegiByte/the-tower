---
{
  "reviewed": "2026-12-26",
  "type": "decision",
  "name": "Corkboard and carrying: drafts as notes in Tower 3D",
  "summary": "A floor keeping drafts shows them as notes on a corkboard; E takes one into your hand, H hands it to a worker (submit) or to the open desk (a hire on it), and the draft is deleted only once its words reach a session. Drafts are edited in a panel beside the world, by the same editor module the drafts extension's own editor uses.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-04",
  "refs": [
    "hub/extensions/drafts/client/drafts.ts",
    "hub/extensions/tower3d/renderer/src/layout.ts#corkFor",
    "hub/extensions/tower3d/renderer/src/cork.ts",
    "hub/extensions/tower3d/renderer/src/layers.ts#notesOf",
    "hub/extensions/tower3d/renderer/src/notes.ts",
    "hub/extensions/tower3d/renderer/src/acts.ts#OFFERS",
    "hub/extensions/tower3d/renderer/src/spawn.ts#sendCarried",
    "hub/extensions/tower3d/renderer/src/panels.ts#openDraftPanel",
    "hub/extensions/tower3d/renderer/src/hands.ts#holdNote",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/src/tower/http-clients.ts#clientFile"
  ]
}
---
**Problem.** Tower 3D could neither show nor send drafts ([[collections]]): a prompt kept for later had no place in
the building, and the open desk ([[workstations]]) had nothing to start a worker on.

**Why.** The user keeps the next prompts for running work as drafts, then sends each to a worker or a new one.
In the building that reads as notes on a wall, taken to whoever should do the work. Editing has to work there
too, beside the world (a draft is a narrow panel at the side, the world still in view), without leaving for the
tower page.

**How.**
- **One editor, two layouts.** The draft editor's logic (saves queued, another writer's change taken unless the
  editor holds edits, a conflict held until settled, unsettled edits kept as a new draft on leaving, send only after
  a save) is [`extensions/drafts/client/drafts.ts`](ref:hub/extensions/drafts/client/drafts.ts): DOM-free, its
  collection reads and writes passed in. It is the client file of the bundled drafts extension ([[extensions]]): the
  extension's own editor runs on it, and Tower 3D imports it as `/x/drafts/drafts.js` (served by
  [`clientFile`](ref:hub/src/tower/http-clients.ts#clientFile)), going on without drafts when a replacing extension serves no such file
  ([`clients.ts`](ref:hub/extensions/tower3d/renderer/src/clients.ts)). Each keeps its own textarea, layout and autosave timer. The tower's server never imports it:
  what drafts mean stays with renderers.
- **The corkboard** ([`corkFor`](ref:hub/extensions/tower3d/renderer/src/layout.ts#corkFor)): only on floors where the
  `drafts` collection is the drafts extension's (`draftsOf` reads its `by`: a plain one of that name is no drafts), on the left of the floor's shared wall ([[shared-wall]]). Each note is a paper card titled by
  its draft's first lines over its tag ([[item-tags]]), the text fetched once per `modifiedAt`
  ([`notes.ts`](ref:hub/extensions/tower3d/renderer/src/notes.ts), through the shared
  [`itemTitles`](ref:hub/src/shared/titles.ts#itemTitles)); a [`notesOf`](ref:hub/extensions/tower3d/renderer/src/layers.ts#notesOf)
  layer keyed by project and id draws a note again when its title changes.
- **Carrying** is renderer state, the app db's `hand` holding `{ project, id }` ([[tower3d-system]]), not kept across
  reloads: the file never moves, so a reload just puts the note back. A draft deleted while in your hand leaves it,
  with a toast. The carried note's title is derived from the cache wherever it shows.
- **Verbs** ([`OFFERS`](ref:hub/extensions/tower3d/renderer/src/acts.ts#OFFERS)), with H meaning "hand over what you carry":
  to a worker offering `submit`, or to the open desk, which hires a worker on the note.
- **Sent, then deleted** ([`sendCarried`](ref:hub/extensions/tower3d/renderer/src/spawn.ts#sendCarried)): the text is read
  after the editor's last save, then submitted or spawned as the prompt. Submitted to a worker, Tower 3D deletes the
  draft. A hire on the note, at once or through the new-worker form, says what it was started from, and the drafts
  extension deletes the draft once the worker takes it ([[extensions]]). The note leaves your hand on a success; a
  failure keeps it there. Words still unsaved in an editor when its draft goes become a new draft
  ([`follow`](ref:hub/extensions/drafts/client/drafts.ts#follow)).
- **The panel** ([`openDraftPanel`](ref:hub/extensions/tower3d/renderer/src/panels.ts#openDraftPanel)) lies on the right like
  the reader, saving as you type, on leaving, and before a carry or a send; deleting offers Undo ([[press-feedback]]).

**Alternatives considered.**
- *E hands over at a worker.* E already sits at a worker; one key would mean two things depending on your
  hands. H is its own verb, offered only with a note in hand; an aimed verb's key comes before H's global use
  (the overview).
- *Q puts the note back.* Q means "look closer" everywhere; putting back is the corkboard's own use (E).
- *Read and carry only, editing in the tower page.* Leaving the building to fix one word breaks the flow, and a
  copied editor would drift from the page's on its trickiest part.
- *The carried title stored at take time.* A note taken before its text arrived kept `…` for good.
- *Notes for every collection.* Only drafts have verbs (spawn, submit).
