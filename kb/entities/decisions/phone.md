---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Phone: the tower on a phone, a renderer in a bundled extension",
  "summary": "The bundled phone extension contributes the renderer phone, served at /r/phone/: the Inbox, the workers with their Briefs, and what was shown and kept, as screens sized for a phone, opened full screen from a home screen. It stands on the board, the routes and the shared library as any extension's renderer does; the core names it only among the bundled ids.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-16",
  "refs": [
    "hub/extensions/phone/extension.json",
    "hub/extensions/phone/renderer/phone.js",
    "hub/extensions/phone/renderer/inbox.js",
    "hub/extensions/phone/renderer/workers.js",
    "hub/extensions/phone/renderer/library.js",
    "hub/extensions/phone/renderer/menu.js",
    "hub/extensions/phone/renderer/renderer.json",
    "hub/extensions/phone/renderer/manifest.json",
    "hub/src/shared/floor-picker.ts#floorSheet",
    "hub/src/shared/extensions.ts#BUNDLED"
  ],
  "links": [
    { "to": "renderers-in-config", "verb": "uses", "carries": "a renderer an extension's manifest contributes, at /r/phone/, the config's renderers.phone over its fields" },
    { "to": "inbox", "verb": "uses", "carries": "what wants the user and the read marks, where the inbox extension runs" },
    { "to": "comms-view", "verb": "uses", "carries": "its home view at what waits on the user, mounted as the Inbox's messages" },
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
  phone rather than the page made narrower: the Inbox, what needs the user, from the bundled `inbox` extension's
  `inboxOf` ([`inbox.js`](ref:hub/extensions/phone/renderer/inbox.js)), its asks as cards answered in place only where
  one tap answers them (a permission that writes nothing, the trust screen, an offer's choice), anything more opening
  the ask's sheet in a `<tower-drawer>`, then the messages for the user in Messages' own view (`comms/home` at what
  waits on them), mounted under the cards a screen tall, so Reply, Clear and Clear all act as on the page and a reply
  opens that view's thread on a screen of its own; a worker's unread turns are no Inbox item, only a count on its row
  in Workers; Workers, those on duty by attention (a lamp, the last tool line, how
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
  search on its entry, and each sheet, its own (the ask, a ⋯ menu, a confirm, the floors, the floors over the form,
  the view over the screen)
  and every `<tower-drawer>` a view opens on its screen (heard by its `opened` and `closed`), is an entry of its own,
  so Back and the OS gesture close it first and nothing else.
- *A worker and a document.* Send home in the worker menu uses the shared confirmation and offers Resume for one worker, opening the resumed worker’s screen. A worker opened is marked seen through the inbox's `seen`, only on the user's tap. A worker's Brief has its `card.composer` region at the foot; a shown file or a shelf
  entry is drawn on a screen that is its `board.main` region, in the view the tower picks for its type (`pickView`: a
  markdown file in `tower/document`, an image in `tower/image`, a shelf entry in `tower/shelf`), through the shared
  view host; a location naming another view than that pick (an image of a document, `tower/image` on the document with
  the image's read) has a route of its own, `#v/<view>/<key>~<args>`, so the image opens alone on its screen and Back
  returns to the document. Subjects without a direct screen view (a `thread`, `direct` or `message` subject) resolve
  through `displayed` to the ancestor view declaring `shows` (`comms/home` on `board`), which receives `show(subject)`
  and replaces the route entry in place so Back returns straight to the caller. A route carries every arg of its location, each encoded and joined by `/`
  ([`argsPart`](ref:hub/extensions/phone/renderer/library.js#argsPart)), so Messages' thread and message, or a
  document's copy, reach the view through a link, a reload and Back. The phone declares the regions those shared
  views ask for where the page does (`document.head`, where Messages' Discuss sits, `document.foot`, the acts on a
  section, a passage and lines picked in Changes, a review's note box among them): the view host draws nothing for a
  region its renderer leaves out, so a missing one drops what extensions offer there without a word.
- *Every ⋯ is the shared subject menu.* The phone hosts the one `subjectMenus` the page and Tower 3D host
  ([`phone.js`](ref:hub/extensions/phone/renderer/phone.js)), as a `<tower-menu presentation="sheet">`: a worker's,
  a showing's, a kept item's or a document's ⋯ in its header is a `<tower-menu-button>` on the subject's key, drawn only
  where the menu has something to offer, and the menu's lines are the page's, run by the phone's own runners (Send home
  and what else asks through the confirm sheet, a worker's tab as its screen, a subject on its screen), less a line
  opening a worker's terminal, which the phone has none of; Dismiss or Done marks only the wait the menu was filled with. Ahead of a
  worker's lines it adds what waits on the user, each snooze, Wake and Dismiss or Done
  ([`menu.js`](ref:hub/extensions/phone/renderer/menu.js)), as the page's snooze button offers them. A subject a view
  holds on the bus (a message, a file open in the Files tab) has its menu through `held`, and the phone lends views
  `menuArea` and `menuButton`, so their rows and ⋯ open it too. While open the menu is a sheet entry of its own
  (`menu:<key>`). The phone's own ⋯ on its tabs' screens is a drawer of its own, the colour scheme. A worker's fields
  (`<tower-fields>`) sit over its screens' segments, a quarter of the screen at most and scrolling, hidden while the keyboard is up. The regions `card.head` and `shown.head`, which were the phone's
  own ⋯ sheets, are drawn nowhere and stay declared, deprecated, until 3.0.
- *A view over the screen.* Its `board.dialog` region is a tall sheet from the screen's foot, titled as the page's
  dialog is (`dialogLabel`): display with a view the region offers on the subject, or on one it is of, opens it there,
  as an extension's command opens its own place on screen (the exports picker). Its height follows the visual viewport,
  so a field in it stays above the keyboard; a view of `"size": "fit"` gets a sheet as tall as what it holds, and the
  view it holds is lent the kit's `close`, which steps the sheet off as Back does; a reload closes it, as on the page, and display of a screen closes it
  first. `tower/settings` is hidden there: its tabs are regions the phone doesn't draw.
- *An ask answered on the phone.* The library's form ([[ask-by-keys]]) answers it: at the foot of the worker's Brief,
  which the Brief brings, and in a sheet over the Inbox, which the phone runs with `answerIn`. The phone shows no
  terminal, so it names the worker's as one on the computer, where a wait only a terminal answers is answered.
- *A lost tower is said.* A board error stands as a strip between the header and the screen, the same
  [`boardErrorHtml`](ref:hub/src/shared/health.ts#boardErrorHtml) the page and Tower 3D show, until a board comes
  again; while the tower is lost the screen is dimmed and its times stop at that moment ([[board-errors]]).
- *Made for the hand.* Its type is one step larger than the tokens' (no field under 16 px, which iOS zooms into), it
  keeps its frame above the keyboard by following the viewport (`followViewport` on its root, the frame that
  height from that top), and a web app manifest opens it full screen from a home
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
