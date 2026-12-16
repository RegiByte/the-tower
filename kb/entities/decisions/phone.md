---
{
  "type": "decision",
  "name": "Phone: the tower on a phone, a renderer in a bundled extension",
  "summary": "The bundled phone extension contributes the renderer phone, served at /r/phone/: the Inbox, the workers with their Briefs, and what was shown and kept, as screens sized for a phone, opened full screen from a home screen. It stands on the board, the routes and the shared library as any extension's renderer does; the core names it only among the bundled ids.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-16",
  "reviewed": "2026-12-16",
  "refs": [
    "hub/extensions/phone/extension.json",
    "hub/extensions/phone/renderer/phone.js",
    "hub/extensions/phone/renderer/inbox.js",
    "hub/extensions/phone/renderer/workers.js",
    "hub/extensions/phone/renderer/library.js",
    "hub/extensions/phone/renderer/renderer.json",
    "hub/extensions/phone/renderer/manifest.json",
    "hub/src/shared/floor-picker.ts#floorSheet",
    "hub/src/shared/extensions.ts#BUNDLED"
  ],
  "links": [
    { "to": "renderers-in-config", "verb": "uses", "carries": "a renderer an extension's manifest contributes, at /r/phone/, the config's renderers.phone over its fields" },
    { "to": "inbox", "verb": "uses", "carries": "what wants the user and the read marks, where the inbox extension runs" },
    { "to": "renderer-is-disposable", "verb": "follows", "carries": "it holds no capability: every act is a verb of the API" }
  ]
}
---
**Problem.** The tower page needs a wide screen, a keyboard and a terminal. On a phone the user wants to know who waits on
them, answer, read what was made and write a prompt. And a renderer the core declares by name is one the core has to
know, so it grows with each renderer that ships.

**Why.** A phone's screens are a design of their own, which a disposable renderer gives without touching the page
([[renderer-is-disposable]]). A capability that can be an extension is one ([[extensions]]): the user turns this
renderer off or replaces it as any other, and a whole renderer used every day stands on nothing an outside author lacks.

**How.**

- *A bundled extension with a manifest and no server* ([`extension.json`](ref:hub/extensions/phone/extension.json)):
  it contributes the renderer `phone`, served at `/r/phone/` ([[renderers-in-config]]), and its guide. Its `wants`
  name what it draws of others: the inbox's client and read marks, and the reviews' thread, which its layout orders
  among a worker's screens. Each is drawn while it runs and left out while it doesn't. The core names it in
  [`BUNDLED`](ref:hub/src/shared/extensions.ts#BUNDLED) alone.
- *Three tabs, each answering one question.* [`phone.js`](ref:hub/extensions/phone/renderer/phone.js) is sized for a
  phone rather than the page made narrower: the Inbox, what wants the user, from the bundled `inbox` extension's
  `inboxOf` ([`inbox.js`](ref:hub/extensions/phone/renderer/inbox.js)), its asks as cards answered in place only where
  one tap answers them (a permission that writes nothing, the trust screen), anything more opening the ask's sheet in
  a `<tower-drawer>`, its news as rows with Done; Workers, those on duty by attention (a lamp, the last tool line, how
  long ago it was heard, its unread turns from `card.x.inbox.unread`), the floor shown picked in a sheet of floors to
  search ([`floorSheet`](ref:hub/src/shared/floor-picker.ts#floorSheet), those with workers on duty first), one New
  worker button opening the shared new-worker form in a sheet (`spawnIn`) on the floor shown, or on the only floor
  that can start one, or else on none, Start waiting until one is picked; the form's floor is changed in the same
  sheet of floors stacked over the form, keeping what was typed, and the phone then opens the worker it starts; and
  each floor's past workers read from `GET /archive/<project>`
  ([`workers.js`](ref:hub/extensions/phone/renderer/workers.js)); a view's `run('spawn')` opens the same sheet, on a
  draft from the drafts editor's Start session, the draft deleted once a worker starts on it; the Library, what was
  shown, each floor's shelf and its collections, a collection or a markdown shelf entry a searchable list
  (`mountItemList` over the titles reads) whose document steps to its neighbours in the list
  ([`library.js`](ref:hub/extensions/phone/renderer/library.js)). The tabs hide inside a subject.
- *Back closes what opened last.* Every screen stands on the shared history helper: each keeps its scroll, floor and
  search on its entry, and each sheet, its own (the ask, a ⋯ menu, a confirm, the floors, the floors over the form)
  and every `<tower-drawer>` a view opens on its screen (heard by its `opened` and `closed`), is an entry of its own,
  so Back and the OS gesture close it first and nothing else.
- *A worker and a document.* A worker opened is marked seen through the inbox's `seen`; Done goes through its `done`,
  both only on the user's taps. A worker's Brief has its `card.composer` region at the foot; a shown file or a shelf
  entry is drawn on a screen that is its `board.main` region, in the view the tower picks for its type (`pickView`: a
  markdown file in `tower/document`, an image in `tower/image`, a shelf entry in `tower/shelf`), through the shared
  view host; a location naming another view than that pick (an image of a document, `tower/image` on the document with
  the image's read) has a route of its own, `#v/<view>/<key>~<arg>`, so the image opens alone on its screen and Back
  returns to the document.
- *An ask answered on the phone.* While a worker waits on the user, a sheet in the composer's place draws what it asks
  from its `board.waiting` entry (`ask`, `call`, and the call as what it asks, `asked`, one shape for every runtime),
  reading the call (`toolCall`) only for what an edit or a write puts in its file, which it shows before it offers
  Allow, and answers through `ask/answer`: a question's options by their labels, a permission or a plan by intent;
  Claude's trust screen through `ask/trust`. A refusal is said in the sheet by its code. A wait that names no call, or
  one that doesn't say what it asks, is left to the terminal.
- *Made for the hand.* Its type is one step larger than the tokens' (no field under 16 px, which iOS zooms into), it
  keeps its foot above the keyboard by the visual viewport, and a web app manifest opens it full screen from a home
  screen.

**Alternatives considered.**

- *The page made responsive*: its panes, tabs and terminal don't fit a narrow screen, and a layout for both compromises
  each.
- *A renderer the core declares*: the core would hold its name and folder, and turning it off would need a key of its
  own.
- *The renderer's files at the extension's root*: everything below a renderer's root is served, the manifest and the
  pictures of the README among it, so the files sit in `renderer/`.

**Impact.** Turning the extension off (`extensions.phone.off`) takes `/r/phone/` away and leaves the rest as it was. Its
address, its web app manifest and scope, and what it keeps in `tower.store` hang on the renderer's name, so a home
screen's icon lasts as long as the name does.
