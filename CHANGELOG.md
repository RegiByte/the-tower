# Changelog

**Frozen.** The entries below are history. A release's notes are now the message of its annotated tag `vX.Y.Z`:
`tower update` prints the ones it passes, `git tag -n99 vX.Y.Z` shows one,
and `git for-each-ref refs/tags --sort=-v:refname --format='%(contents)'` shows them all, newest first.

A change is flagged, here as in the tags, when it asks something of you:

- **host restart**: the host's code changed. It updates when restarted (`tower down`, then `tower up`), which ends
  every session and shell; sessions can be resumed. `tower update` says when the running host is older.
- **API major**: the renderer API broke a renderer (a rename, a removal, a changed meaning); the entry says what.
  A renderer kept apart from the tower moves with it, and its pin (`/tower.js?v=<major>.<minor>`) with it.
  Additions move only the API's minor and ask nothing.
- **config**: a key of `~/.tower/config.json` is new or changed.

Commit messages hold the detail.

## v2.39.0

The last entry here: from this release on, each release's notes are the message of its tag. `tower update` from
v2.39.0 on prints them; read this release's with `git tag -n99 v2.39.0`, and every later one's the same way.

## v2.38.1

Attach in the New worker form works in Tower.app (#838). Nothing to restart beyond the tower (`tower update` does
it); `tower app` rebuilds Tower.app with its file picker.

- **Fixes.** A click on Attach no longer closes the New worker form in Tower.app, and closing the file picker without
  choosing a file no longer closes it in a browser. Tower.app shows a file picker, so Attach can pick files there.

## v2.38.0

The phone starts workers, and files attach from any composer (#836). API 2.79, an addition. Nothing to restart
beyond the tower (`tower update` does it).

- **New worker from the phone.** Workers has one New worker button; the form opens in a sheet, Start opens the new
  worker, and closing it keeps the prompt as a draft. A draft's Start session works on the phone too.
- **A floor picker that scales.** Workers filters by a "Floor" row that opens a searchable list, floors with workers
  on duty first. In the New worker sheet the floor is always shown and can be changed at any time; it starts on the
  floor you filtered to, or waits for you to pick one.
- **Attach.** A paperclip in the New worker form and the chat composer, on the page and the phone, uploads files
  (on iOS: photos, camera, files) and types their paths where the caret is.
- **Fixes.** A picker inside a phone sheet no longer closes the sheet, and an open sheet no longer resets the
  Workers floor filter.
- **For renderers:** `spawnIn` and `closedIn` on `/lib/spawn.js`; `attachHtml`, `wireAttach`, `typeAtCaret` and the
  floor picker on `/lib/view.js`.

## v2.37.0

A worker's side screens on the phone (#834). API 2.78, an addition. Nothing to restart beyond the tower
(`tower update` does it).

- **The phone: Brief, Shown, Changes, Reviews.** Under a worker's header, a row of segments, each with its count,
  drawn from the views the tower offers on a worker (an extension's included). Back walks them and each comes back
  where you left it.
- **Shown:** everything a worker showed, as a list by day with titles, first lines and thumbnails, or a grid. On the
  desktop page each shown document is already a tab, so the page leaves this view out; naming `tower/shown` in the
  `card.panes` order of `renderers.page.layout` brings it back.
- **Changes** of a worker whose worktree is gone are read from its kept branch, and fit a phone's width.
- **Reviews** fit a narrow pane, and a reply or a new note is written in a sheet.
- **For renderers:** `titles/shown/<id>` and `thumbnail/<id>/<path>` (macOS only; elsewhere it answers
  `unavailable`).

## v2.36.0

Back on the phone goes where you expect (#832). API 2.77, an addition. Nothing to restart beyond the tower
(`tower update` does it).

- **Back closes a sheet.** On the phone, Back (Safari's button or the edge swipe) closes a sheet a view opened, such
  as a document's contents or ⋯, and leaves you on the screen beneath it.
- **Back returns you where you were.** A Brief comes back at its scroll with the same tool runs open, and a document
  at its scroll, after opening one of its images alone, for example.
- **The doc renderer (`/r/doc`) follows links.** Picking a row in the shelf view there opens it, and a document's
  images open alone; what it can't draw opens on the tower page.
- **For renderers:** `<tower-drawer>` fires `opened` and `closed`; a view's `kept` hands back where it was left, and
  `place.keep` saves it on the history entry.

## v2.35.0

Autotidy finds more landed work, and documents can be pinned (#826-#828). API 2.76, an addition. Nothing to restart
beyond the tower (`tower update` does it).

- **Autotidy.** A lane cut from another lane's branch counts as landed once its work is on origin's default branch,
  and the checkout panel says it landed there. Kept branches are matched by the checkout recorded on them, so a
  worker's branch is tidied even after it switched to another. Nothing unlanded is removed; a branch a worker made
  itself stays listed in Tidy. Checkouts left before this release still wait for a press of Tidy.
- **Pin a document.** A shown document's menu pins it (Pin document), on the page and the phone, or
  `tower x pins pin-shown <file>`. It gets its own row in the sidebar's Pinned, opens onto the worker that showed it,
  archived or not, and stays in the Inbox past the retention (pins 1.1, inbox 1.3).
- **The phone:** a shown document's header has a ⋯ when an extension offers something to do with it.

## v2.34.0

The Inbox forgets what workers long gone home left behind (#824). API 2.75, an addition. Nothing to restart beyond
the tower (`tower update` does it).

- **Retention.** A worker gone home for three days (the inbox's `retentionDays` setting) leaves nothing new in the
  Inbox: its answers, what it showed, and its checkout's review notes once every worker there is past it. A pinned
  worker keeps its items. What needs you is never dropped. It applies to the past too, so an old backlog clears on
  its own (inbox 1.2).
- **Extensions:** a fold reads every card, the archive's included, through `cards()`, as a call already could.

## v2.33.0

The phone's next pass, wave one (#819, #821, #822), checked on a real iPhone. API 2.74, an addition. Nothing to
restart beyond the tower (`tower update` does it).

- **Images zoom themselves.** An image opens fitted to the screen, small ones enlarged, on the paper's own tone in
  both schemes; pinch, drag, double tap, the wheel and the keys zoom and pan it while the page stays put. A new
  `<tower-zoom>` element does it, on the UI SDK's viewport. An image in a document opens alone with a tap or a click,
  and Back returns to the document.
- **Clear all.** The Inbox's New list clears in one go, confirmed first: every worker seen up to what you saw, with
  what it showed, and every review note done. What arrives while you confirm stays. `tower x inbox clear` does the
  same from the command line (inbox 1.1).
- **The phone:** toasts sit at the top, under the header; a light/dark toggle in the tab screens' ⋯; the Brief fits
  the width, only code, tables and diffs scrolling sideways; every confirm, Send home's included, is a sheet.
- **`npm run tool:ios`** checks a renderer in real iOS Safari in the Simulator, on a device of each worker's own.

## v2.32.0

The phone, rebuilt (#816): three tabs, each answering one question, checked over four rounds on a real
iPhone. No API change; nothing to restart beyond the tower (`tower update` does it).

- **Inbox, Workers, Library.** The Inbox holds what needs you (asks, stranded workers) and what is new, with Done per
  row. Workers groups everyone by what they need, each row its lamp, last tool line and when it was last heard, plus
  a Gone home list from the archive. The Library lists the shelves and collections as searchable lists.
- **Asks answered where they belong.** A permission or trust is one tap from its row; an edit opens its diff first,
  and a question or a plan opens the full ask sheet in a drawer.
- **A worker's ⋯** copies its id and sends it home. Back walks the whole history, restoring scroll, filters and
  search; the OS gesture closes an open sheet first.
- **The reader gets the width.** Section actions and the outline open as sheets; tables and code scroll in their own
  box, everywhere, and stay tables for screen readers. The drafts editor works on the phone.
- **iOS Safari:** the composer and answer fields sit right above the keyboard, Safari's toolbar takes the screen's
  own colour, and the page no longer pinch-zooms.

## v2.31.0

The groundwork for the phone's redesign, and what it brings to the desktop (#808-#814). API 2.68 to 2.73, additions.
Nothing to restart beyond the tower (`tower update` does it).

- **Documents read wider and act deeper.** Section actions open from a ⋯ on each heading instead of a column beside
  the document, a popover with a mouse and a drawer by touch, and every heading under a section now has its own ⋯
  (a new `subsection` subject; narrate 1.11 listens to one, or from it to the end). A Full width toggle in a
  document's toolbar uses the whole pane; the alignment buttons show in Column only.
- **Collections and shelf entries are searchable lists.** Each file's title, first line and tag, grouped by month
  where dated, read in one call (`GET /titles/...`). The shelf's row of entry pills is gone; on a narrow screen the
  list and the open file take turns.
- **What a worker showed is in its Brief,** where it happened in the conversation, on the page, the phone and Tower
  3D; a tap opens it.
- **A waiting worker's ask is on the board** (`Wait.asked`): a renderer answers a command, a question or a plan
  without reading it per worker. An edit or write is said by its lines; its diff stays on the call's read.
- **The `inbox` extension** (bundled): what needs you, derived from the board, with read and Done marks kept as facts
  in its own stream, so they agree on every device. No view draws it yet; the phone's redesign will.
- **For renderers:** `/lib/history.js` keeps a renderer's place in the tab's history (the phone's Back restores
  scroll and closes a sheet first); `<tower-drawer>` over the UI SDK's Drawer.
- **Workers read their context use** in `tower whoami`, and each worker's in `tower agents`, instead of guessing it.

## v2.30.0

Three fixes to the phone view (#806). API 2.67, an addition. Nothing to restart beyond the tower (`tower update` does
it).

- **A shown image draws as an image.** The phone opened every shown file as a document, so an image drew as its bytes.
  It now picks the view by the file's type, as the page does.
- **Back walks the whole way back.** Opening a markdown collection on the shelf left Back reloading the same document,
  and a phone opened from a bookmark or the home screen could go back one step and no further.
- **"Open its terminal" shows only where a terminal opens.** A renderer may lend `kit.displays(subject, { view })`:
  whether `display` would show that subject here. `chat` offers its terminal link only where it says yes, so the
  phone no longer shows a link that does nothing.

## v2.29.0

The phone shows what an edit or write changes before you allow it, and three fixes from using it (#804). API 2.66, an
addition. Nothing to restart beyond the tower (`tower update` does it).

- **An edit or write asks with its change.** A permission for Claude's Edit and Write, and opencode's write, now
  carries what it writes (`writes` on the ask), and the phone's ask sheet draws it as a line diff, 12 lines first,
  Show all for the rest, long lines wrapped. Renderers draw it alike from `/lib/diff.js`.
- **The phone view's offer fits a phone.** Narrow toasts and notices stack their words above their buttons, so the
  tower page's offer no longer squeezes into a column at 390 px; the phone's own notices no longer sit half off-screen.
- **No "Apple / Apple".** An option whose description repeats its label shows the label alone, in every renderer.
- **The Answer button reads as live in dark.** The phone's filled buttons take the page's primary colours.

## v2.28.0

The tower page is lighter on a worker that has resumed (#798, by Glauco Neves). API 2.65, an addition. Nothing to
restart beyond the tower (`tower update` does it).

- **A closed earlier session holds nothing in the page.** An earlier session's fold in the Brief kept every turn of
  that session in the document while closed, and the last workers opened stay mounted, so a long lineage cost every
  board draw tens of thousands of hidden nodes. A closed fold now draws its summary alone, and its turns are drawn
  when it opens; the page's Brief and Tower 3D's logbook both. Renderers draw it with `foldedBriefHtml`, redrawing on
  a fold's `toggle`; `briefHtml` keeps its meaning, deprecated until 3.0.
- **"N new" counts on a resumed worker.** Messages arriving while you read above the end of a worker that had resumed
  were never counted: `saidKeys` listed the earlier sessions last.
- **The page's clock writes only what changed.** Each second it rewrote every "ago" and the limits pill, and each
  write had the page's style and layout worked out again.

## v2.27.0

The phone, part 1: a phone renderer centred on the Brief that answers a waiting worker, the board sent to pages as
changes, and a few fixes (#794-#801). API 2.59 to 2.64, additions only. **config:** if you ran the example `chat`
extension, delete `extensions.chat` from your config. Nothing to restart beyond the tower (`tower update` does it).

- **A phone renderer, `/r/phone/`.** Who waits on you first, then each floor's workers, then what workers showed you
  and the shelf. A worker opens to its Brief and a box to send it a message. A worker waiting on a permission, a
  question or a plan gets a sheet in place of the box: allow, or deny with a reason; pick answers by label, several
  or your own; approve a plan or send it back with feedback; trust a folder. Shown documents and shelf entries open
  read only. Add it to your home screen to open it full screen. The tower page offers it once on a phone-sized touch
  screen. Not the terminal: terminals don't scroll by touch.
- **A waiting worker can be answered without its terminal, safely.** `POST /ask/answer` and `POST /ask/trust`, for
  Claude and opencode, answer a dialog by keys: they move to the option you picked, read the screen to check it is
  the one highlighted, and only then confirm. When the dialog moved (answered elsewhere, or a release reorders it)
  they put it back as they found it and refuse with a code saying why, so a stale answer never lands on the wrong
  option. The board says what a wait asks (`ask`) and the tool call it asks about (`call`), and a tool call reads as
  one ask shape for every runtime, so a renderer draws an ask without knowing a runtime's wording.
- **Waits the board missed.** A worker asked several things at once (opencode) now stays waiting until the last is
  answered, and a subagent's permission prompt now shows its worker as waiting; before, both read as working.
- **`chat` is bundled.** The box that sends a worker a message ships with the tower, fit for touch. **If you ran the
  example**, delete `extensions.chat` from `~/.tower/config.json`: nothing breaks if you don't (the bundled chat
  runs), and `tower config check` warns until you do. A user extension with id `chat` is refused until renamed.
  `phone` is a built-in renderer name now: a `renderers.phone` entry of yours overrides its fields.
- **The board goes to pages as changes.** A page received the whole board on every change, about twice a second
  while workers work, nearly always one field of one card. Pages now read `/board/changes`: a whole board, then only
  what changed (a heartbeat is tens of bytes instead of the whole board). Renderers and extensions still read a whole
  board through `tower.subscribe`, its unchanged parts the same objects as before and frozen; `tower.onChange` gives
  the change to whoever wants it. `/board` is unchanged.
- **A renderer's files are compressed and cached.** Files under `/r/<name>/` went without compression or cache
  headers; they are now gzipped and revalidated by ETag, which cuts a renderer's first load and most of a reload on
  a slow link.
- **Fixes.** A shown document with a second `#` heading lost its contents. A flaky server test was a real race: two
  reads of one checkout could delete each other's git lock. Narrate names a document's first section by its title.
- **Claude 2.1.335 is tested.**

## v2.26.2

A worker no longer refuses prompts from outside its terminal after its terminal answers a colour query (#792, by
Glauco Neves). API unchanged. Nothing to restart beyond the tower (`tower update` does it).

- **A terminal's colour reply no longer holds the composer.** Claude asks the terminal for its background colour
  (OSC 11) as it starts, and the answer was counted as typing. When it landed after a worker's first prompt had
  started a turn, the tower took the composer as holding text: the card offered no prompt and a prompt sent from
  outside the terminal was refused, until one was submitted from the composer. It is a race, so only some workers
  were hit. Any OSC reply ended by BEL or ST is now untyped; a bare `ESC ]` is still Alt+], a key. Sessions already
  stuck recover when the tower restarts, since their logs are folded again.
- **Claude 2.1.334 is tested.** The runtime checks' default roots move to `/var/tmp`, which macOS's nightly cleaner
  leaves alone.

## v2.26.1

`tower update` reads the releases from `origin` (#788, by Glauco Neves), and the markdown editor's toolbar tips open
on its side (#787). API unchanged. Nothing to restart beyond the tower (`tower update` does it).

- **`tower update` sees every release whatever branch the checkout is on.** It fetched the tags from the current
  branch's upstream, so a checkout left on a branch tracking a fork saw only the fork's tags and said "Up to date"
  while newer releases were out. It now fetches them from `origin`. A clone whose tower remote has another name
  (such as `upstream`) is now refused until that remote is named `origin`, the remote the tower already cuts and
  lands on: `git remote rename upstream origin`.
- **The editor's toolbar tips open away from the text.** With the toolbar below the selection, a button's tip opened
  upward, over the selected text; it now opens on the toolbar's side.

## v2.26.0

The markdown editor keeps the keys typed into it, and its toolbar opens where a selection starts (the editor bugs
pass: #784, #785). API 2.59. Nothing to restart beyond the tower (`tower update` does it).

- **Keys typed into the editor stay in it.** The tower page and Tower 3D took a key as typing only in an input, a
  textarea or a select, so in the markdown editor N jumped to the next waiting worker, ? opened the keys sheet and
  Escape closed the editor. A key typed into editable content, or into a field inside a shadow root, is now a field's
  everywhere, Tower 3D's walking keys included. Renderers read the same test as `typedInto` from `/lib/keys.js`.
- **The toolbar lines up with the selection's start.** A selection of several lines opened the toolbar centred over
  the editor; it now stands above the selection's first line, from where the selection starts, inside the editor.
  It also stays inside the text's view: it no longer covers the open search panel, nor falls below the editor when
  a selection is taller than it or scrolled out of it.

## v2.25.3

Send home on a stranded worker with a hire still running deals with the hire, all the way through (#781, by Glauco
Neves, and #782). API unchanged. Nothing to restart beyond the tower (`tower update` does it).

- **Resume brings back the worker sent home.** Sending home a stranded lead ends only the hire still running under
  it, and the toast's Resume now resumes that hire, on the tower page, the card head and in Tower 3D. Before, it
  resumed the stranded lead.
- **The confirm and the tip name who goes.** The Send home confirm asks to send home everyone under the stranded lead,
  and the button's tip names the hire it ends, not the lead.

## v2.25.2

A click on a notification, or on a line of the menu bar's waiting list, opens the worker in place again (#778, by
Carlos Bonetti). API unchanged. Rebuild Tower.app with `tower app` to pick it up; nothing else to restart.

- **Tower.app opens a waiting worker in place.** The app changed the hash in place only when the window's path was
  `/`, which it never is: `/` redirects to `/r/<name>/`. So every click reloaded the window, and a default renderer
  that frames others read the worker's id as one of its renderers' names. The app now asks `GET /renderers` which
  renderer `/` opens and, when the window shows it, changes the hash with no reload.

## v2.25.1

A spawn is no longer refused, now and then, as "Session … already exists" (#776). API unchanged. Nothing to restart
beyond the tower (`tower update` does it).

- **A fresh session id each time.** Workers started in the same second share all but a short random part of their
  session id, so a new one could draw the id of a session that had just ended and be refused. The tower now draws
  again while a session's log holds the id.

## v2.25.0

⌥W takes any selected worker off duty: it sends a running one home, as before, and lets a stranded one go (#774, by
Glauco Neves). API 2.58. Nothing to restart beyond the tower (`tower update` does it).

- **⌥W lets a stranded worker go.** A worker stranded by a host restart offers Let go, not Send home; ⌥W now runs
  whichever the selected worker offers, through the same confirm as its button. A stranded worker with a hire still
  running under it is sent home, and its Let go button still works by click.
- **The chord is shown where it applies.** The palette's Let go entry and the card head's Let go button show ⌥W while
  ⌥W does Let go. The `?` sheet calls the command "Send home or let go"; `keys.send-home` in the config still rebinds
  it, now for both.
- **For renderers:** `offDutyVerb` in `/lib/cards.js` says which of the two the command does for a worker.

## v2.24.0

A worker's brief shows every message in the whole conversation and follows it as it grows; drafts are written in a
markdown editor (the Brief and drafts pass: #767, #768, #769, #770, #771, #772). API 2.57. Nothing to restart beyond
the tower (`tower update` does it).

- **Every message in the Brief.** Each message a worker writes to you is its own bubble, the ones in the middle of a
  turn too, not only its last answer, each sized to its text. A bubble is headed by the worker's callsign with its
  runtime (Claude Code, opencode) as a small badge, since several workers' messages can meet in one brief. Tool calls
  run between them.
- **The whole conversation.** A brief shows each conversation whole by default; the "earlier turns" button appears
  only when `brief.pairs` cuts it.
- **Following the end.** A brief stays at its end as messages arrive and lets go when you scroll up. While you're up,
  a **N new ↓** button counts the messages that arrived (never tool calls); a press takes you to the end and follows
  again. On the page and in Tower 3D's desk brief and logbook.
- **On a narrow pane and on a phone.** Tool calls stay inside the width (long paths and commands no longer push the
  brief sideways). Below 560 px of the brief's own width, plain durations step aside; on a touch screen, targets are
  44 px.
- **Drafts in a markdown editor.** A draft is edited as markdown styled in place, as in Obsidian: headings large,
  emphasis styled, its markers shown only on the lines you're on; a dash drawn as a bullet, a task box as a checkbox
  you can click, a quote with a bar, code fences dimmed, a table drawn as a grid until you click into it. The file
  stays exactly what you typed: opening a draft changes nothing, and an edit changes only what you edited. Select
  text for a toolbar (bold, italic, strike, code, link, heading); type `/` at a line's start for blocks (headings,
  lists, a task, a quote, a code block, a divider, and a table, which asks its columns, then its rows). Enter
  continues a list (the next bullet, number or task box; on an empty item it ends the list). ⌘B, ⌘I and ⌘E format
  while you type in it; ⌘F finds and replaces. Blocks move by their handle, kept apart from the paragraph they land
  by. Autosave, ⌘S, ⌘↵ and the "changed elsewhere" choice work as before.
- **The `doc` renderer is unlisted.** It no longer shows in the sidebar's renderer list or on Tower 3D's paused card;
  it opens from a shown document as before.
- **For extension and renderer authors.** `<tower-markdown-editor>` (`/lib-ui/markdown-editor.js`): markdown in and
  out; `value`, `placeholder`, `readonly`, `label`; `input` (each change, `detail.value`) and `change` (as focus
  leaves). Setting `value` replaces the text with no event and starts a fresh undo history. Its engine is internal and
  loads only on a page that imports it; `tower types` gives you its declarations. A `renderer.json` takes
  `"listed": false` to stay out of the drawn renderer lists (`GET /renderers` still lists it, with the field). In
  `/lib/brief.js`: the follow machine (`followHandlers`, `FOLLOWING`, `watchFollow`, `followExecutors`, types `Follow`,
  `FollowEvent`, `FollowEffect`), `briefNewHtml`, `briefNewCss`, `saidKeys`, and `BriefView.callsign`.
- **Deprecated, removed at 3.0:** `brief.pairs` (config), and `withWhole` and `withWholesRead` in `/lib/brief.js`.

## v2.23.0

A document a worker shows gets a toolbar, a table of contents and a column of its own, also in a tab of its own; the
right-click menu answers to "archive" (the markdown pass: #762, #763, #764, #765). API 2.54. Nothing to restart beyond
the tower (`tower update` does it).

- **A toolbar over a document.** A markdown file a worker shows, and the shelf's markdown, get a toolbar above them:
  Contents, where the column sits (left, center or right in a wide pane) and Copy, which copies the whole markdown
  source. The text keeps one readable measure (860 px) everywhere.
- **Contents.** A document with three sections or more lists its sections and the level below them, beside the text
  while the text keeps room (about 520 px), otherwise in a popover from the Contents button. The entry you're
  reading is marked as you scroll, and a press takes you to it. The first entry is the document's title when it opens
  with one.
- **Contents and section actions, each on the side you pick:** Settings › Layout › Documents, kept per browser.
  Defaults: contents left, section actions (narrate's Listen) right. A section's name beside its actions wraps rather
  than being cut.
- **A document in its own tab.** "Open in a browser tab" on a shown markdown file opens the same view in a tab of its
  own (`/r/doc/`): contents, toolbar, section actions, live as the file changes, in the page's theme. When the worker
  is gone, the tab says so and links the file.
- **"archive" finds Send home and Let go** in the palette. The floor's past workers are called **Past workers** in its
  menu, the palette and their pane; "archive" stays the word for where they go.
- **Fixed:** a click in a board section's padding wrote a stray key into the sidebar's folded state.
- **For extension and renderer authors.** In `/lib/layout.js`: `actionRegion` draws a subject's extension actions as
  buttons (wrap form) and runs them through the renderer's own kit; `addedButtonHtml`, `drawnActions`;
  `shownTabHref`, the address of a showing's own tab. In `/lib/viewer.js`: `VIEWER_KEYS` `docContentsSide`,
  `docGutterSide`, `docColumn`, `docContents`, types `DocSide`, `DocColumn`. A verb's words take `keywords` the
  palette finds it by. A renderer's `renderer.json` takes `themesOf`: it draws in another renderer's themes, its
  frames included. The built-in renderer `doc`. `docs/extending.md` has each.

## v2.22.0

Picked text gets a toolbar of what acts on it, and the last native controls in settings and Reviews move onto the
tower's elements (the passage pass: #757, #758, #759). API 2.51. Nothing to restart beyond the tower (`tower update`
does it).

- **A toolbar over picked text.** Picking text in a file a worker showed (markdown, text or an html page) no longer
  opens the quote prompt: a small toolbar appears over the selection, one icon per action on it, its name in the tip.
  Ask opens the prompt to the worker beside it, ready to type; Listen (the narrate example) reads the selection aloud.
  Select to copy and nothing gets in the way. The toolbar follows the selection as the document scrolls, and a prompt
  you were typing comes back if you click into the document.
- **Font fields suggest faces.** Settings' Text, Headings and Code fields list the faces installed and take any name:
  Enter or a pick sets it, leaving the field keeps the face set, Enter on an empty field goes back to the shipped one.
  The terminal size shows a line of terminal text at the size typed.
- **Send a review to another worker** from the caret beside Send: a "Send to" menu, each worker with its checkout,
  the current one checked. A pick changes who receives; it sends nothing.
- **Copy a worker's callsign or branch** with a click on it in the worker's header.
- **Choices fit their labels** (the Brief's Rendered/Raw, Changes' Unified/Split, the settings' choices).
- **Changes' header wraps** in a narrow pane, its file headers still sticking under it.
- **For extension and renderer authors.** A region can declare arity `toolbar`: its views and commands drawn as a
  `<tower-toolbar>`, a view opening on a press. A view's words take an `icon`, as a command's do. New in `/lib-ui/`:
  `<tower-toolbar>` and `<tower-toolbar-button>`; `<tower-popover>` opens at an element or a point with `openAt`
  (`offset`, `initial-focus`); `<tower-menu>` draws a radio item's check and fires `valuechange`. `data-tip-side`
  ("top" or "bottom") stands a tip on the side named. In `/lib/`: `toolbarHtml`, `toolbarButtonHtml`, `glyphHtml`,
  `viewGlyphOf`, `whereParts`. A renderer that keeps `passage.acts` at arity `one` now gets its view in a popover at
  the selection. `docs/extending.md` has each.
- **Fixes.** An Escape closing a list inside the settings dialog no longer empties the dialog. Emptying a custom
  combobox and leaving it no longer sets the empty value.

## v2.21.0

The sidebar gives its space back, and settings is a dialog extensions can add to (the sidebar pass:
#749–#752, #755). API 2.48. Nothing to restart beyond the tower (`tower update` does it).

- **The status tally is one line.** Each count above zero is a lamp and a number, named by its tip on hover or focus;
  the rate-limits chip sits at the line's right and opens leftward. Only when every count is high at once does the
  limits chip drop to a second line, so no count is ever hidden. At the sidebar's narrowest, its scrolling part grows
  from 55% to 73% of an 800px-high window.
- **A light/dark button** sits in the sidebar's top row: a press flips the scheme you see (System stays in
  Settings). On a narrow sidebar the host's state shows as its lamp alone, its words in its tip.
- **The sidebar's foot folds.** The config path and the renderers row fold behind "config · renderers", folded until
  you open it; the Extensions entry stays in sight with its lamp.
- **Settings is a dialog.** The gear opens it, with tabs: Appearance (scheme, type, text size, then the theme previews),
  Accessibility, Alerts, Layout and Extensions. Each section says whether it changes this browser or the tower for
  every screen. The palette's "Settings…" opens it, and "Theme…" opens it at Appearance. Both are commands you can bind (`keys.settings`, `keys.scheme` for light/dark).
- **Extensions' settings in the dialog, by opt-in.** A setting appears only when its extension marks it in its
  schema (`"x-settings": "<tab>"`). Bundled: autotidy's worktrees and branches, floors' root, quota's reading
  interval. An extension can describe each choice so its tip says what it does. The dialog writes the tower's
  value, checked by the same schema the config reads; emptying a field unsets it, and a floor's own value shows
  with where it is set.
- **Choices take the keyboard.** The settings' choices, Changes' Unified/Split and the Brief's Rendered/Raw are one
  Tab stop each; the arrow keys choose.
- **For extension and renderer authors.** New in `/lib-ui/`: `<tower-collapsible>`, `<tower-choice>` (read
  `valuechange`; a press still clicks an item carrying the old `data-` mark, but a key fires no click) and
  `<tower-tabs>`. In `/lib/elements.js`: `choiceHtml`, `tabsHtml`. Library modules now define the elements they draw
  (`/lib/settings.js`, `/lib/brief.js`, `/lib/spawn.js`, and `/lib/view.js` for the core views), so a renderer
  importing them needs no `/lib-ui` import. Mark a setting `"x-settings": "<tab>"` to offer it in the dialog, or put a
  view of your own in a tab with `optsInto: ["settings.<tab>"]`; describe a setting's choices with `oneOf` of
  `{ const, title, description }`. `display` takes `{ view, options }`. `choice()` of
  `/lib/settings.js` is deprecated until 3.0: use `choiceHtml`. `docs/extending.md` has each.
- **Fixes.** A toast's action button draws right in a renderer of one's own. A tower element no longer passes off a
  nested element's events as its own (a choice inside a tab panel switched the tab). The playground's toasts stay on
  screen and its grid fills the width. A wheel over a theme preview scrolls the settings.

## v2.20.0

The tower's elements grow from the UI SDK, and a playground shows each of them in every theme (the components pass:
#739–#747). API 2.44. Nothing to restart beyond the tower (`tower update` does it).

- **A resizable sidebar.** Drag the line at the sidebar's edge, or focus it and use the arrow keys; a double-click
  returns it to its default width. Your width is kept for this screen, and so is the shells' height, which reset on
  reload before. The sidebar stays between 20rem and what leaves the main pane 480px.
- **The sidebar's entries stay one line.** Entries that don't fit beside the row's buttons go behind More…, at any
  width and however many extensions add; pin the ones you want always in place.
- **Popovers and menus on the UI SDK.** The card's details and "left running", the settings, limits and new-shell
  popovers, the tabs' "+n" and the sidebar's More… are now the tower's own elements, with the SDK's keyboard, focus
  and dismissal: a press into a shown document or a terminal closes them, Escape gives focus back to the button. The
  page's hand-built menu is gone.
- **For extension and renderer authors.** New elements in `/lib-ui/`: `<tower-split>` (two panes and a grip, sized in
  px and kept per viewer) and `<tower-popover>`; `<tower-menu-button>` can make a button of your own the menu's
  trigger. In `/lib/`: `passEscapeOut` (an Escape pressed in a frame reaches the dialog holding it), `.tower-fit`
  (the pane fit as a class; every mounted view gets it), and the morph's `data-owned="attributes"` mark, which lets a
  view's redrawn button carry what the SDK writes on it. `docs/extending.md` has each.
- **The playground**, for people and agents developing the tower: every `tower-*` element and shared behavior as a
  scene, from fixture data, in each theme and scheme, with a door for agents (`window.playground`). Add it as a
  renderer from your checkout's `renderers/playground` (`docs/extending.md`); the sandbox adds it on `up`.
  `tool:lib-ui` runs its scenes' checks in Chrome and WebKit on every SDK bump.
- **Fixes.** A layout's pins now come first in the four action regions that ignored them. The reviews thread shown on
  its own fits the pane like every other view. A git read the tower's own stop cuts off no longer logs a scary
  "git reader exited". The UI SDK is at 0.1.0-beta.18.

## v2.19.0

Pick the page's theme from the page, live, and the two new themes get the room they were designed for (the theme pass:
#728–#735). API 2.41. Nothing to restart beyond the tower (`tower update` does it).

- **The theme picker.** "Open Theme" in the palette shows every offered theme, and Default, drawn on the page's own
  parts (a floor, two workers, buttons, a menu, the terminal's colours) in light or dark. **Use here** sets this
  screen only; **Make it the tower's** writes `renderers.<name>.theme` for every screen, as an agent would; **Use the
  tower's** clears this screen's choice. Your tweak sheets stay on top of either. Renderers get the same through
  `tower.theme`, and `renderer.json`'s `themeSample` lets a renderer draw its own parts in the previews.
- **Shown documents follow the theme.** A shown markdown file, a kept item, a link card and Tower 3D's document panels
  draw in the theme the screen draws (`frameLook` in `/lib/design.js`), switching live. A shown `.html` page stays its
  author's.
- **Neon where you are.** New tokens let a theme glow a worker card at rest, on hover and when selected, and the main
  pane at rest and while you work in it; Flamingo now spends its neon on the selected worker and the focused pane.
  More character tokens close the gaps a Lobby-like look needed: a card's own surface, a heading colour, weights for
  names, labels and the brand, the primary button's shape, body tracking and leading, the hover lift apart from the
  heads of views, and the floor sign's bar and badge. The default look is unchanged.
- **A flush main pane.** In a theme whose main pane is raised (Aqua, Flamingo), the worker's head, the terminal, shown
  documents and every view run to the pane's edges (`--main-pad`); the shells' foot belongs to the same surface. The
  default look keeps its spacing. View authors: "Write a view" says how a body fits a flush pane (`PANE_FIT`).
- **Crews as trees.** A crew hangs from its head's lamp: a trunk, a rounded elbow into each hire, the trunk stopping at
  the last, a nested crew drawing its own; adapted from the Lobby renderer (MIT, © Felipe Taboada). A card short of
  room drops its elapsed time before its status word. Themes can restyle the lines (`--tree-line`, `--tree-radius`).
- **Fixes.** A click inside a shown document or a Tower 3D panel closes an open popover (settings, menus), in Safari
  and Tower.app too. Folded sidebar sections centre their heading; a menu's highlight sits inside its rounded corners.
  The sidebar's row drops its second Learning center button, and a layout's `hidden` now hides actions in the four
  regions that ignored it. A shown document's rounded corners lose a dark hairline. The tower starts in about a second
  after a landing that bumps the API, where it refolded every log before.

## v2.18.0

The sidebar takes what extensions add, and the page gets two themes to choose from (the sidebar pass: #721–#726).
API 2.36. **config**: a new key, `renderers.<name>.theme`. **API change of meaning** (see Themes). Nothing to restart
beyond the tower (`tower update` does it).

- **Sections in the sidebar.** Above Floors, extensions add sections (a view at the new `list` scale), each folding to
  its heading and count; Settings › Sidebar sets each Open, Folded or Off. The page's own first section is **Waiting
  on you**: the queue `N` walks, oldest first, a row opening its worker, × dismissing it in every window.
- **Pins.** A worker's ⋯ and header have **Pin to sidebar** with an optional note; pinned conversations stay in the
  sidebar's Pinned section after their worker is sent home and open from the archive. Workers pin too:
  `tower x pins pin --note '…'`, `unpin`, `list`. The badge shows a pin, and any extension's badge can carry an icon
  (`Badge.icon`).
- **Nav entries.** The Floors · Stats row holds entries that open a view in the main pane: Floors is home, Stats now
  opens in the main pane (every floor or one), and the Learning center sits there too. An extension asks for an entry
  with `"optsInto": ["board.nav"]` on a board view; four show and the rest are behind More…, whose menu pins any of
  them into the row. The page's `[data-side-view]` buttons and `#stats` are gone: Lobby and Artifacts read them.
- **Themes are offered, and you pick one.** A manifest's `themes` now names each theme,
  `{ "page": { "<name>": { "title", "file" } } }`, and offers it as `<extension>/<name>`; nothing loads until the
  config picks it: `"renderers": { "page": { "theme": "themes/flamingo" } }`. The config's own `themes` paths keep
  loading on top. **For authors:** the 2.30 list form is refused with the fix in its error; it was loaded as soon as
  it was installed, which made two bundled themes impossible. This changes what the key means; it shipped two days
  ago and is treated as fixing v2.17.0's model rather than as a major.
- **Aqua and Flamingo,** bundled in the `themes` extension, light and dark: sea and horizon; sunset and neon. With
  them, new character tokens let a theme raise the main pane above the sidebar's ground and ring a worker card in its
  status colour, and set the terminal's sixteen colours (`--ansi-*`). The default look is unchanged.
- A crew's drag grip takes its lamp's place on hover again. The page targets current Safari (26+) and Chrome.

## v2.17.0

The tower page takes a theme, and its look gets one system (pass 3c, the look: #710–#719). API 2.31. **config**: a new
key, `renderers.<name>.themes`. Nothing to restart beyond the tower (`tower update` does it).

- **Themes.** A theme is one stylesheet of tokens, loaded over every sheet the tower draws: from the config
  (`"renderers": { "page": { "themes": ["/path/to/theme.css"] } }`) or from an extension's manifest (`themes`). It
  recolours and reshapes the page and its terminal, in light, dark and more contrast, and changes live with no reload;
  it can't show what the tower hides. `docs/extending.md`'s "Write a theme" replaces copying the page, and
  `examples/extensions/harbor/` is a whole one. The tower's CSS now sits in cascade layers, so a theme's plain
  selectors win without weight; only tokens are promised, among them twelve new character tokens (roles, corners,
  elevation, type).
- **Labels in one style** across the page, and menu group headings in it.
- **One menu per worker.** Its head's ⋯ and its row's open the same menu; "Pin to the head" and "Pin to the row" bring
  an action or a line out of it. A shown file's Finder and editor are pinnable lines, pinned by default.
- **Buttons on screen or in the menu only:** Settings' "Buttons on screen" sets it per group (a floor's sign, trays,
  directories, shelf; a worker's row and head; a showing), as does "Show on screen" in each Pin to…. Every group is
  shown by default; badges always stay; whatever is hidden stays in its ⋯ and ⌘K.
- **Menu items carry their hint** as a muted line under the label, at most two lines. A floor's Kept lines say "none
  kept yet", "1 kept", "3 kept".
- **The learning center opens over the page,** in a dialog, so a worker keeps running behind it. Extensions' views can
  open there too (the `dialog` scale).
- **Comboboxes** show their chevron and line their group headings up with their items; a tooltip steps aside while
  its own list or menu is open.
- The UI SDK is at 0.1.0-beta.16.

## v2.16.0

Three keyboard additions to the tower page, from Glauco Neves (#703, #704, #706). API 2.23. Nothing to restart beyond
the tower (`tower update` does it): the new default chord rides the board, so a page reload alone doesn't pick it up.

- **⌥W sends the selected worker home**, through Send home's own confirm and Resume toast. It is the keymap's
  `send-home`, rebindable or unbound (`null`) under the config's `keys`. Send home's button tip names the chord, and
  the palette lists it once, as the selected worker's own entry.
- **A key to start a worker on any floor:** `spawn-pick` opens the palette over the floors a worker can start on.
  Typing narrows them by name, and a pick opens the new-worker form there. With nothing typed, the selected worker's
  floor comes first, then recent picks. It has no default chord, since a browser keeps ⌘N and ⌘⇧N for its windows:
  bind it in Tower.app (`"keys": { "spawn-pick": "Meta+Shift+N" }`), or run "New worker on a floor" from ⌘K.
  `/lib/palette.js` adds `spawnPickEntries` and `rankSpawnPick`.
- **A click on a worker's Terminal tab focuses its terminal**, as the pane chord already did, so typing needs no
  second click.

## v2.15.0

The tower page keeps what you hold while it redraws, everywhere a working worker's churn reached it (pass 3b, the
morph, closes: #698–#701), and the Brief shows a tool call finishing while its turn is still open. API 2.22. Nothing to
restart beyond the tower (`tower update` does it).

- **The Brief redraws a call finishing, or a step, mid-turn.** It read again only when the worker's status or its
  latest tool changed, so a call that ended inside an open turn stayed "running" until the turn ended.
- **Focus, selection, scroll and open state survive a redraw** in the sidebar's floors (a subject menu opened from a
  row stays open; folds, trays and the scrolled list keep), the tab row (its sideways scroll, focus on a tab and its ⋯,
  the "+n" list open), the Brief (a selection in an answer, an expanded answer, an open tool call, the scroll; an
  open running call keeps refreshing) and Tower 3D's logbook. The page no longer freezes the sidebar and tab row while
  a menu is open.
- **A grid cell with heads hidden shows its shown tabs again.** The panes' tabs now give up their labels' width before
  a shown tab is pushed out of the row.
- An ended subagent's row fades once instead of restarting its fade on each redraw.
- For renderer and extension authors: `BriefView.scope` and the drawn session as `BriefView.adds`' second argument
  (2.21); `markdownKept(text)` in `/lib/markdown.js`, `markdownHtml` cached by text (2.22). A worker's tablist holds
  only its tabs (through `aria-owns`), and no element id repeats when a view is mounted twice.

## v2.14.0

A shown tab's menu sits on the tab and pins what you want drawn there (#694, #696), and more of the page keeps what you
hold while it redraws (pass 3b, the morph: #692, #693, #695). API 2.20. Nothing to restart beyond the tower
(`tower update` does it).

- **A shown tab's ⋯ is on the tab it acts on,** beside its title and close, instead of at the far end of the tab row.
- **A shown tab draws only what you pin.** Its ⋯ has "Pin to the tab": the tab's own lines and extensions' commands,
  each a check. "Open in a browser tab" is pinned by default, so a tab reads title, ↗, ⋯, ×; unpin it and it stays
  unpinned. Everything else stays in the ⋯. A link's tab, which already opens outside, draws no second ↗.
- **Focus, caret, selection and scroll survive a redraw** in the reviews thread (a note being typed keeps its text,
  caret and selection while notes arrive), the Changes view (the pick's note box, a file's sideways scroll), the card
  head and every region's actions (a narrow head keeps what it tucked behind ⋯; a new action keeps its dot).
- **The Changes view's scope picker is a combobox,** chosen by mouse or keyboard. A button's tooltip no longer shows
  when it gets focus from a press.
- For renderer and extension authors (2.20): `MenuLine.icon`, `MenuPin`, `menuPins` and `MENU_LINE_IDS` in
  `/lib/palette.js`, `IconName` in `/lib/view.js`. A region whose subject has menu lines can pin them by id. The view
  host writes each mount's scope as `data-scope`, and a region's action ids carry it, so no id repeats when a view is
  mounted twice.

## v2.13.0

The tower's panels start keeping what you hold while they redraw (pass 3b, the morph: #683, #685–#688), and two fixes
to what you see every day (#689, #690). API 2.19. Nothing to restart beyond the tower (`tower update` does it).

- **Shown tabs keep their titles again.** Since v2.12.0 a worker's shown tabs shrank to a few letters instead of the
  tab row scrolling, worst in a grid cell with heads hidden, also in a narrow card view.
- **A worker's processes are one line in its menu,** "End N processes…", which opens the confirm listing them. It
  shows once the worker has stopped, never for the commands it is running. Earlier conversations are their own group,
  one line each.
- **Focus, caret and scroll survive a redraw** in Stats (the page and Tower 3D), Policies, the kept, drafts, reviews
  and policies trays, the rail, the tally, notes, the tip, the limits and extensions popovers, the shell dock,
  settings and the palette. A settings field being typed in keeps its text while another window changes prefs; if
  both change the same one, a field left unchanged since it was drawn takes the other window's value, and an edited
  one saves yours. The palette's highlight stays on its entry when a draft's title lands.
- For renderer and extension authors: `morphPanel(el, html)` beside `drawPanel` in `/lib/view.js` (2.19); every view
  mount gets `ctx.scope` for its ids (2.18); `keepingTyped` in `/lib/settings.js`; and the rule for attributes script
  writes on drawn nodes, the kb decision `drawn-or-owned`: draw them into the html, or own the node.
- For contributors: `npm run tool:act` acts out a working Claude session on a sandbox, on cue.

## v2.12.3

A worker gone back to is ready to type (#681, thanks @GlaucoNeves). API unchanged. Nothing to restart beyond the
tower (`tower update` does it).

- **A worker kept and gone back to has its terminal focused,** as when it first opened. Clicking a worker opened
  earlier in the sidebar left focus on the link, so its terminal needed a click before typing. A worker left on
  another tab (Brief, Changes…) keeps the focus where it is.

## v2.12.2

Pass 3's last polish (#679). API unchanged. Nothing to restart beyond the tower (`tower update` does it).

- **Every worker offers its Brief, whatever its state.** A session that ended without a conversation now has an
  empty Brief ("no conversation yet", no composer) instead of none, so a worker's tabs, and the ⌃⇧<number> keys that
  reach them, are the same on every worker.
- **`<tower-menu>` takes no place in its page's layout.** A page whose body is a grid gained an extra row from the
  closed menu, which left a band below the frame when the sidebar was short.
- A showing's worker line in the subject menu reads "Show <CALLSIGN>'s terminal" or "Show <CALLSIGN>'s brief".

## v2.12.1

Every line of the subject menu works, and the spawn form's model and effort are comboboxes on every runtime (#677).
API 2.17. Nothing to restart beyond the tower (`tower update` does it).

- **Subject-menu lines run as themselves.** A line no longer borrows the menu area as its control, which made most
  lines fail with "pressing: … names nothing it does" (New draft, Open in editor, Reviews, Add to grid, Name tab,
  Narrate). Each kind of line has one runner, so a kind with none fails the typecheck. `/lib/view.js` gains
  `pressingAs(ask, request)`, which marks controls busy by a key of their own; `pressing` is built on it.
- **Menus say what is true and where they go.** Kept → a collection opens the collection, not a new item's editor.
  Ticks follow what is open each time the menu opens: `tower-menu` fires `payloadchange` on every opening, as its
  contract says. A repo's link reads "Open on <host>"; a showing's worker line names the worker's terminal or, once
  it has gone home, its brief. A menu never repeats what clicking its subject already does. Line ids are unique
  within a menu, checked as it is built.
- **`tower-combobox` takes `custom`:** typed text that matches no option can be the value, chosen only by Enter or
  ⌘↵; arrows or an exact label choose an option, and leaving the box restores the chosen value. The spawn form's
  model and effort use it for runtimes whose model list may not name every model (opencode).

## v2.12.0

The tower's own elements, built on the UI SDK, and the page's first use of them: a subject menu on every floor,
worker and showing, and a searchable model picker in the spawn form (#673, #674, #675). API 2.16. Nothing to restart
beyond the tower (`tower update` does it).

- **The tower's elements, at `/lib-ui/`.** `tower-combobox`, `tower-menu`, `tower-menu-button` and `tower-menu-area`
  are custom elements any renderer or extension can use by importing `/lib-ui/<module>.js` and writing the tag. Each
  wraps the UI SDK's parts (`@ui-sdk/web`, pinned at `0.1.0-beta.10`, bundled once), so keyboard, focus, ARIA and
  touch come from the SDK and the look from the tower's tokens. The contract is each `tower-*` tag with its
  attributes, properties and events; the `ui-*` elements built inside are implementation that any SDK pin may change,
  styling them included. An element writes no attribute on itself, so a page that morphs its html keeps it intact.
  `/lib/elements.js` builds their html for views that draw strings, and `/lib/morph.js` gains `domId(place, key)`,
  an element's id from a place and a data key (provisional). The standard for adding the next element is in
  docs/extending.md and the kb (`tower-elements`).
- **The subject menu.** Right-click (or long press, or ⋯) a floor's sign, a worker's row or a showing's tab: one menu
  lists the subject's verbs and its contents (kept collections, shelf, repos, showings), with a tick on what is open.
  `subjectMenu(board, key)` in `/lib/palette.js` builds it from the board, so any renderer can offer the same menu.
  The page's buttons stay; the menu is a second way in. While the menu is open, the sidebar and the tab row hold
  their redraw and catch up when it closes.
- **The spawn form's pickers are searchable,** on the page and in Tower 3D. Typing filters and highlights the first
  match; Enter or ⌘↵ chooses it without starting the worker; leaving the box without choosing shows the chosen value
  again; ⌘↵ with the box closed starts the worker, as before.
- **`tool:webkit` takes `--rclick x,y`,** a real right-click, and `tool:lib-ui` checks the elements under 100 ms
  morphs in Chrome and WebKit.

## v2.11.0

Extensions contribute surfaces, the tower gets a learning center, past conversations are reachable by session, and
the board stops resending every second (#666, #667, #668, #669, #670, #671). API 2.14. Nothing to restart beyond the
tower (`tower update` does it).

- **Extensions contribute renderers, shelf entries and collection items.** An extension declares them in its
  manifest (`renderers`, `shelf`, `items`) as the same data as their config entries; enabling the extension is the
  only config it needs. A collection is the union of your files and each extension's folder, read in place: your
  item of the same name shadows an extension's, `tower own <tag>` copies one into your collection to edit (your copy
  gets no updates from the extension; delete it to get the extension's back), and `tower unkeep` refuses an
  extension's items. A contributed policy offers until you approve it, as any policy does; its `check` line runs
  before any approval, as the extension's own code does. A renderer of your own can ship as an extension
  (docs/extending.md).
- **Tower-wide collections.** An extension's collection with `scope: "system"` is kept for every floor under
  `collections/_tower/<collection>/`. **config**: `_tower` is never a floor id, and `tower config check` refuses it.
  A config `renderers` entry with no `root` over nothing is now a warning, not a failure.
- **The learning center.** The welcome and the skyline's greeting carry Learning center and Take the tour: the
  center lists the guides by category and searches their titles, keywords and text; the tour starts a worker on your
  first floor that teaches from them (on Claude only for now). An extension's guides appear in it with its name. The
  skyline's greeting is a region, `board.skyline`, any extension can put a board command in (API 2.14).
- **Past conversations.** `tower agent` takes a session id as well as a callsign, so an older holder of a callsign is
  reachable; `tower callsign <CALLSIGN>` lists every worker that carried one; `tower kept` names the conversation
  each item was kept in. The handbook tells workers to read past conversations this way, never from a log.
- **A quieter board.** The weekly budget's pace leaves the board: renderers compute it with `pace()` from
  `/lib/cards.js` and the budget's new `day` (API 2.12), so a board that didn't change isn't sent again. The event
  streams and served modules go gzipped. On a test tower: about a fifth as many boards a minute, and 19 times fewer
  bytes per open page. **For renderers:** `board.today.budget.pace` was always optional and is now absent; a renderer
  that drew it computes it instead (`/stats` still carries it).
- **Runtime checks.** One runner checks a new Claude or opencode release against its recorded scenarios; Claude
  2.1.327 is tested.

## v2.10.0

Extensions get a place of their own, and a job on the board carries its process (#661, #662, #663, #664). API 2.11.
Nothing to restart beyond the tower (`tower update` does it).

- **Extensions, off the quota badge.** The sidebar's foot has an Extensions entry, marked when an extension isn't
  running. Hovering or focusing it lists every extension with its state, each problem written out; a click opens the
  Extensions view in the main pane: each extension's version, whether it is bundled or yours, what it offers, and
  each problem with its fix. The quota badge keeps only rate limits.
- **For renderers:** `/lib/extensions-panel.js` draws the same panel from `board.extensions` in any renderer, and
  the core's `tower/extensions` view mounts it (API 2.11).
- **A job's pid.** Each job on `board.jobs` and `GET /jobs` carries its `pid`, which is also its process group, so
  an extension can find what a job runs on the machine. Read it only while the job's `state` is `running`: once it
  is over, the system may give the number to another process (API 2.10). Thanks, Felipe.
- **Untested runtimes,** when more than one is, each take a line of their own in the page's notes and Tower 3D's
  HUD. Thanks, Felipe.

## v2.9.0

Your own callsigns can join the tower's instead of replacing them (#659). Nothing to restart beyond the tower
(`tower update` does it).

- **Callsigns you add.** `callsigns` in the config also takes `{"names": [...], "mode": "add"}`: new workers draw
  from the tower's names and yours, a name in both taken once. `"mode": "replace"` (or leaving `mode` out) uses only
  yours, as a plain list always has. A setting that can't name workers says how to fix it, on the board and in
  `tower config check`. Workers already named keep their names. **config**: optional; a list keeps working.

## v2.8.4

Tower 3D's last shared state finds its owners, and the shared record is gone (#655, #656, #657). Nothing to restart
beyond the tower (`tower update` does it).

- **For contributors:** Tower 3D's viewer record, what is in your hand (a draft or a beer) and the showings you have
  seen live in the app's db, each changed by an event. The draft deleted while in your hand and the first board's
  seen showings are computed where the board is taken, so no executor dispatches. `state.ts` is deleted: each type
  lives with the field it types.

## v2.8.3

New callsigns to draw workers' names from, and Tower 3D's world and view state find their owners (#651, #652,
#653). Nothing to restart beyond the tower (`tower update` does it).

- **92 more callsigns.** New workers draw from 248 names; `DANTES` is now `DANTE`. Workers already named keep their
  names. A `callsigns` list in the config still replaces the default one.
- **For contributors:** Tower 3D's world owns what it builds (its levels, layers and the people walking in and
  out), hiring hands the world its hires, and the door mode, music, meter, visited floors, origins and stored layout
  live in the app's db, each changed by an event. Four view-state fields are left in the shared record.

## v2.8.2

The Changes panel reads a checkout through its private index copy, and Tower 3D's shared state keeps folding into
its owners (#645, #646, #647, #649). Nothing to restart beyond the tower (`tower update` does it).

- **The Changes panel reads through the checkout's private index copy,** the one the board's status reads already
  use: it no longer rehashes recently touched files on every poll, and its untracked list and diff read one
  snapshot of the index. What it shows is unchanged. When the copy can't be written under `cache/index`, the read
  fails with what to do: free the disk, fix the folder's owner, or delete the system root's `cache/`, which is safe.
- **For contributors:** Tower 3D's models and kit come through `assets.got()`, its simulated clock is the `sim`
  resource (`?stepped` read where it starts), and where you stand is the `walker` resource. A read of the models
  before they load fails by name. Nothing changes in what you see.

## v2.8.1

The tower watches its sessions and config through the same file watcher as everything else, and Tower 3D's shared
state starts folding into its owners (#642, #643). Nothing to restart beyond the tower (`tower update` does it).

- **The sessions and config watches no longer share Node's folder watch.** On macOS that watch runs every folder
  through one FSEvents stream, which drops events whenever another folder watch opens or closes. Both now go
  through parcel like the tower's other watches, the config's ignoring the system root's folders, so log and cache
  writes never reach it. A session log made while the tower starts is no longer missed.
- **For contributors:** ten of Tower 3D's shared `s` fields now live with the module that owns them, and the kb's
  `machines` decision says when per-frame animation is a cell rather than a machine. Nothing changes in what you see.

## v2.8.0

Shown files and shelf pages follow their file live in Tower 3D and on the shelf, and fixture logbooks read real times
(#639, #640). Nothing to restart beyond the tower (`tower update` does it).

- **Tower 3D's showings stay current.** A file shown at a worker's desk, or a picture open in the reader, draws again
  when it changes on disk, renamed or written in place, and keeps its scroll; the desk monitor and the gallery picture
  repaint with it. A deleted file stays drawn until it is written again.
- **Shelf markdown pages stay current,** on the tower page and in Tower 3D's reader, with their scroll kept. A file
  newly matching a shelf entry's glob still shows on the next load.
- **Views age what they draw by their renderer's clock.** A collection's tray and the Policies panel read the clock
  the renderer lends them, so a pinned page (`?at`, a fixture) shows ages as of that instant.
- **Tower 3D's fixture logbooks** draw an answer's time and how long it took, instead of "Invalid Date".

## v2.7.2

Sessions start without a trust dialog again (#636). Nothing to restart beyond the tower (`tower update` does it).

- **No "Adding a new directory" dialog at every start.** Claude Code 2.1.326 asks to trust a directory passed as
  `--add-dir` outside a trusted one, for that session only, so every spawn stopped on the floor's collections
  directory. The tower now grants that directory, and a worktree's link sources, as `additionalDirectories` in the
  session's settings, beside the project's other repos: the same file access, with no prompt and nothing loaded from
  them. Launch contributors may now pass `--add-dir` themselves.

## v2.7.1

Tower 3D's rewire is finished: every part is handed what it needs, and a fixture page is its own record (#633, #634).
Nothing to restart beyond the tower (`tower update` does it). API 2.9.

- **Tower 3D starts without a page-wide binding:** each module takes the resources it uses from its start or as
  arguments, the archive reads and the titles are resources of their own, and every import is static again. Nothing
  changes in what you see.
- **Tower 3D's fixture pages (`?board=`) keep to their fixture.** A fixture page is started from its own record, with a
  tower that answers from the fixture file, so it no longer recalls or writes the viewer's kept spot, and no longer
  sends verbs or reads a floor's data from the tower it runs on. A kept item in a reviews collection reads on a
  fixture page as it does live.
- **For contributors:** Tower 3D's API, wall clock, monitors and pictures are resources, and the `FIXTURE` checks are
  gone. A member added to the renderer API fails Tower 3D's typecheck until the fixture tower decides how to answer it.

## v2.7.0

A shown file's tab follows the file as it changes, and Tower 3D's page is split into resources (#628, #629, #630,
#631). Nothing to restart beyond the tower (`tower update` does it). API 2.9.

- **A shown file's tab draws it again as it changes on disk**, whether the file is written in place or replaced by a
  rename, and keeps where you had scrolled. Before, the tab kept its first draw until the file was shown again or the
  page reloaded. The file is watched only while a tab shows it.
- **Tower 3D's page is split into the resources it is made of** (the world, the views, hiring, the HUD, navigation,
  the panels, the app, the controls, the frames, the feed, the door and the kept spot), each started once what it
  needs has. `main.ts` is gone. Nothing changes in what you see.
- **Tower 3D's fixture pages are steady:** a worker that was never prompted shows an empty logbook, and the Changes
  panel's "read … ago" counts from the page's own clock.
- **For renderers:** the kit lends a view its renderer's clock as `now()` (API 2.8), and a renderer passes the clock
  it draws with. `tower.versions(read, fn)` calls `fn` with a file read's `modifiedAt` each time the file changes,
  `null` while it is gone, over a `version/<read>` stream on the mux (API 2.9).
- **For contributors:** `tool:frames`' panels scenario closes each panel whose subject leaves, on a new `leaving`
  fixture.

## v2.6.1

Tower 3D runs on one app loop, and a held key no longer beeps in Tower.app (#619, #620, #621, #622, #623, #624, #625,
#626). Nothing to restart beyond the tower (`tower update` does it). API 2.7.

- **A held verb's key no longer beeps in Tower.app.** Once a held verb ran (letting a worker go, say), each repeat of
  the key still down went back to the app, which beeped until the key was released.
- **A game is left when you go to any other panel** in Tower 3D: its frame clears and the music comes back.
- **Tower 3D's panels, motion, aim and board handling run through one app loop**: every panel opens and closes by
  events, a panel whose subject left closes in the board's handler, rides, flights and cuts are kept as when they
  started, the plan is derived from the board it was made from, and the archive, titles and stats reads arrive as
  events. Nothing else changes in what you see; `tower3d.events()` shows each step.
- **For contributors:** `tool:frames`' panels scenario waits for the Stats answer before taking its stage.

## v2.6.0

Tower 3D starts as a system of resources, and the loop can be watched (#614, #615, #616, #617). Nothing to restart
beyond the tower (`tower update` does it). API 2.7.

- **Tower 3D's big screens show their picture from afar.** From the overview, a screen's frame could draw over part of
  its picture, or all of it, depending on the order its materials were made.
- **Tower 3D starts its long-lived parts in dependency order:** the extension clients, the lighting setting, the
  stage, input, music, the terminal and the model loads, then the page. A part that fails to start is named on the
  loading screen, with what it held back, and `tower3d.ready()` rejects with the same words. Nothing waits at the top
  level of a module any more, so an import cycle can no longer hang the page silently at boot.
- **For renderers:** a loop from `/lib/machine.js` gains `subscribe(listener)`, called with each event it handled and
  the effects its handler returned, in the order handled; it returns the unsubscribe. A listener that throws leaves
  the loop as it was and rejects on its own.
- **For agents:** Tower 3D's door adds `tower3d.events(after?)`, the last 200 events its loops handled with their
  effects, as plain data; a board in them reads as a short summary.
- **For contributors:** `test:tower3d-boot` fails on any import cycle among Tower 3D's modules, naming them.
  `tool:frames` draws canvases in software (Chrome's GPU text varied a few pixels between loads), keeps both walks
  when a scenario does not repeat, and records a `panels` scenario: each panel route opened, worked and closed, with
  a hash of the panel's markup and the events between stages (`record <label> panels`).

## v2.5.0

Smoother Tower 3D, terminals sized to their pane, copy buttons that work everywhere, and a reviewer hired like any
worker (#605, #606, #607, #609, #610, #611, #612). Nothing to restart beyond the tower (`tower update` does it). API 2.6.

- **Tower 3D stutters less.** The roof party worked out every guest's walk again on each board, about once a second;
  the walks are now kept until something they are worked out from changes. Main-thread time lost to slow frames
  dropped by about two thirds in measurements.
- **Terminals fit their pane.** Tower 3D's worker panel no longer sizes its terminal a few pixels past the pane, and a
  reopened panel no longer draws it a font size smaller until clicked. The page's watching terminals had the same
  drop and are fixed alike.
- **Every copy button copies on a page reached under a `hosts` name over plain http.** They all go through one copy
  that falls back to the browser's copy command outside a secure context.
- **`tower x reviews review` takes `hire`'s launch options:** `--runtime`, `--model`, `--effort`, `--callsign`,
  `--command` and other extensions' spawn fields (`--x`). What a review pins (floor, cut, prompt) is refused, as is a
  runtime that can't run the review skill's slash command (opencode, for now).
- **A config file holding no JSON object** (`null`, a list, a string) is refused wherever it is read, in one line
  naming the file, instead of `tower up` and `down` falling back to the default port.
- **The Files tab of a worker whose worktree is gone says so,** with what resuming would do, and a folder that can't
  be listed shows why instead of loading forever.
- **For renderers:** `/lib/view.js` gains `copyText` and `copyTelling`. `cellOf` is deprecated: nothing uses it.
- **For contributors:** CI refuses a pull request that sets `API_VERSION` to a number its base already holds.

## v2.4.1

Terminals draw what the TUI drew, and a slow mouse wheel scrolls (#602, #603). Nothing to restart beyond the tower
(`tower update` does it).

- **No more half-drawn frames.** On macOS, output appended while the tower read a session's log waited for the
  log's next append, so a frame split across writes showed half-applied (a duplicated line, a missed Shift+Enter,
  rows crammed together while scrolling) until the next keystroke or pointer motion. Every viewer, every runtime.
- **A slow mouse notch scrolls the TUI.** A wheel event after a short quiet sends at least one scroll report, so a
  slow notch is no longer swallowed until several add up to a row; a trackpad stroke scrolls as before.

## v2.4.0

Fixes for gaps the opencode runtime showed in its first hand-driven sessions (#600). Nothing to restart beyond the
tower (`tower update` does it). API 2.4.

- **Send Home no longer leaves an opencode worker stranded.** opencode exits 130 on every signal, so its exit read as
  a kill from outside the tower. The tower now logs each kill it makes of a running session and reads that before the
  exit code. On a host older than the current protocol, a kill from the page goes ahead unlogged, as before.
- **How a worker is reached is worded by its runtime** in `tower agents`, `tower agent` and `tower whoami`: an opencode
  worker is reached with `tower submit`, not by a session name that never comes.
- **`tower hire` fails when the worker's command never started** (a missing binary), saying why. Best effort: a
  command slow to fail is hired as usual and its card says so.
- **An opencode worker whose plugin stopped hearing its events** says so on its card, with how to recover while it
  runs.
- **For renderers:** cards gain `eventsLost`.

## v2.3.0

opencode v2 joins Claude Code as a second runtime (#596, #597, #598). Claude Code stays the default and required;
opencode is optional and appears only once `runtimes.opencode` is in the config. Nothing to restart beyond the tower
(`tower update` does it). API 2.3. **config:** `runtimes.opencode` is new (see `docs/config.md`).

- **Start a worker on opencode:** the new-worker form shows a runtime picker once more than one runtime is
  configured, with opencode's model (its reported list as suggestions, any id accepted) and effort; `tower hire
  runtime opencode model … effort …` does the same. With Claude alone the form is unchanged.
- **opencode workers are watched like Claude's:** status, the Brief, cost and context, subagents, permission asks,
  send home and resume. Each starts with `--standalone` and its own state, so it never attaches to a running opencode
  server. What opencode doesn't expose (rate limits, who sent a prompt, slash commands) is declared absent on
  `board.runtimes`, not guessed. Its callsign shows above its composer, as Claude's does.
- **Tested range:** opencode 2.2.5 up to, not including, 2.3. `tower doctor` checks an installed opencode against it
  when it is configured. A future opencode release may break its support before the tower catches up.
- **A worker whose command exits before its runtime starts** says why on its card (a missing binary, a wrong argv),
  pointing at `tower doctor`, instead of only "exited".
- **A worker's callsign is a fact logged at every start,** for every runtime, and workers are named from it.
- **For renderers:** `board.runtimes[id]` gains `statuses`, `models` and `absent`; cards gain `startFailure`; the
  spawn takes `runtime`.

## v2.2.0

The bridge reads Claude's session logs through a runtime normalizer, the first step toward a second runtime (#593), and
the library gains a DOM morph (#594). Nothing to restart beyond the tower (`tower update` does it). API 2.2.

- **Claude is read as one runtime among others.** Its hook and mod events are read only by a pure per-line normalizer
  chosen by the session's runtime; every fold reads normalized events in log order. Boards are unchanged. A session
  naming a runtime the tower has no normalizer for breaks alone, with that reason.
- **A broken log costs only its own session:** the Brief stops at a log's first unreadable line, so a worker resumed
  from a broken session keeps its Brief, and a change in a tool's shape can no longer break a worker's card.
- **For renderers and extensions:** `morph(root, html)` in `/lib/morph.js` (provisional) redraws an element from html
  and keeps the nodes it still describes, so typed text, caret, selection and focus survive. `data-owned` leaves a
  node whole, `data-owned="children"` leaves its children, for regions, frames and elements that keep their own state.
  Adapted from Datastar's morph and idiomorph.

## v2.1.1

Reading a floor's worktrees, and removing one, no longer re-hashes every file of a freshly cut worktree on every read
(#591). Nothing to restart beyond the tower (`tower update` does it).

- **Each checkout's status is read through a private copy of its index** in the system root's `cache/index/`,
  refreshed once. Git can't trust the file times of a worktree it just wrote (or checked out, rebased, pulled), so
  every read hashed its files again, and the tower never writes the real index, so it never healed. On a test floor of
  658 fresh worktrees a full read went from 54 s to 13 s once the copies exist (they survive restarts), a re-read after
  a saved file from 0.2 s to 0.03 s, and removing a worktree from 56 s to 19 s. The real index is still never written
  or locked; deleting `cache/index/` costs one slow read.
- **Discard checks what moved on the real index,** and `worktree remove` keeps git's own check.
- **A fork's snapshot, or a discarded worktree's noted tip, no longer misses an edit** made in the same second and of
  the same size as the index's last write.

## v2.1.0

A floor with many worktrees can cut a new one as soon as the tower starts (#589). Nothing to restart beyond the tower
(`tower update` does it). API 2.1.

- **New worktree is offered once each repo's branches are read,** in milliseconds, instead of after every worktree's
  status, which took about a minute on a floor of 14 repos and ~47 worktrees. Those few reads go ahead of the status
  reads queued behind them. Worktree lists, Tidy and the Changes pane fill in as before, once their reads finish.
- **The new-worker form says why it can't cut yet:** the floor's repos are still being read, or which one git couldn't
  read and what it said, instead of a false "not a git repo with an origin". `tower hire` and Tower 3D's one-press
  hire refuse with the same reason rather than starting the worker in the main checkout.
- **For renderers:** `floor.reading` lists the floor's directories not yet read in full, each with `failed` when its
  first read failed; `hireBlocked` in `/lib/spawn.js` (provisional) gives the reason a default hire waits.

## v2.0.1

Fixes for the workers who run in the tower, from reading how they work in it. Nothing to restart beyond the tower
(`tower update` does it). API 2.0, unchanged.

- **A refused input says what to pass.** When a verb or a read refuses an input its schema doesn't take, core or an
  extension's, the refusal now ends with each refused field's own description from the schema (#586).
- **Reviewers find the thread they are reviewing.** The review skill no longer asks for the author's checkout: a
  reviewer's is its author's when left out. `tower x reviews thread` refuses a path instead of reading it as a thread
  with no notes, and `note`, `thread` and `resolve` say to pass the checkout's name. The skill reads a change from
  `git diff --stat` first and sends a pointer only after its notes were written (#586).
- **For contributors:** `npm run check` runs what CI runs, in CI's order, read from the workflow; `npm run test:one --
  <file>` runs one test file; the kb tool's `review <id>...` marks entities reviewed, and its refusals say why
  `verify` reads committed HEAD; AGENTS.md says a worktree runs `npm ci` first and what skipping it looks like
  (#585, #587).

## v2.0.0

The major release: 2.0 removes what 1.x kept for compatibility, so every user does something once. Read
[`docs/migrating-to-2.md`](docs/migrating-to-2.md), or point a Claude session at it and at your config, extensions,
renderers or fork: it is written to be applied. **host restart** (if your host predates protocol 5), **API major**,
**config**.

Do these in order:

1. **Restart the host** (`tower down host`, then `tower up`) unless it already speaks host protocol 5: an older host has
   every spawn, hire and resume refused, naming the fix. Running sessions stop and stay resumable.
2. **Rewrite your config.** `argv` and `plugins` move to `runtimes.claude.argv` and `runtimes.claude.plugins`, and a
   project's `plugins` and `command` to `projects.<id>.runtimes.claude.*`. A config with a key at its old place is
   refused, on the board and by `tower config check`, which names the new path; it passes once the rewrite is done.
3. **Bump your own extensions** to `"requires": { "tower": "2.0" }`, and move a manifest's `plugins.claude` to
   `runtimes.claude.plugins`. A 1.x extension is refused as too-old, naming the fix.
4. **Rebuild Tower.app** with `tower app`: it gains ⌘F (find in the page) and Tower 3D's mouse-look under pointer lock.
5. **Replace the old CLI words:** `tower policies`, `runs`, `probes`, `note`, `thread`, `send` and `review` live under
   `tower x` (`tower x reviews thread`, `tower x policies list`…). Each old word names its new form.

What went, for extension and renderer authors (API 2.0; the guide has every name):

- **The library is the contract.** The 28 old root modules (`/cards.js` and its siblings, `/reviews.js`,
  `/policies.js`, `/drafts.js`) are no longer served; import from `/lib/`. Library names nothing used are pruned, each
  with a "copy it from v1" line in the guide.
- **One way to act on a subject:** `verbs` and `calls` are gone from every subject; read `actions`.
- **The board drops what the extensions own or nothing read:** reviews', policies' and quota's old copies
  (`card.reviews`, `floor.policies`, `board.offers`, `board.probes`, the top-level limit fields; read `board.limits`
  and the extensions' own subjects), `card.pages`, `sent`, `cols`, `rows`, `card.seat` and `floor.gallery`.
- **Claude-named fields are named by runtime:** `card.runtime` (new), `card.runtimeRelease`, `card.runtimeUntested`,
  `board.runtimes[id]` and `floor.runtimes[id]`.
- **The old hash short forms** (`#shelf/…`, `#draft/…`, `#archive/…`, `#policies/…`, `#kept/…`) open the skyline: copy
  the page's current `#v/…` address instead.

Fixes since v1.114.1: Tower.app's window accepts mouse-moved events, so Tower 3D's mouse-look no longer needs a button
held (#567), and a click into a framed page takes the keyboard while the find bar is open (#579).

`v1` holds 1.x (v1.114.1) for anyone who must stay; `tower update` follows the newest release, which is this one.

## v1.114.1

A fix, and the last 1.x release: main now works toward 2.0, and fixes to 1.x go on the `v1` branch. Nothing to
restart beyond the tower (`tower update` does it).

- **A worker no longer shows as working after a manual `/compact` that a subagent's compaction overlapped.** Since
  Claude 2.1.323 a subagent's compaction says which agent it belongs to; the tower now leaves it out of the main
  loop's compaction, so the worker goes back to watching when its own compaction ends. Tested on Claude 2.1.323.

## v1.114.0

The selected worker on the board, contributed by Glauco Neves (#559). Nothing to restart beyond the tower
(`tower update` does it). API 1.172.

- **Another renderer can act on the worker you have open in the tower page.** A page says which worker it has
  selected with `tower.select(id)` (`POST /viewer/selected`), and the board's `viewers.selected` maps each open page
  to its worker, held in the tower's memory and never logged. The tower page says the worker its main pane is on, so
  `board.viewers.selected[board.viewers.last.page]` is the worker the user is on: a voice page can send "tell it
  to…" there without being given a callsign. `docs/extending.md` has the details, including the case right after a
  tower restart.

## v1.113.2

A fix. Nothing to restart beyond the tower (`tower update` does it).

- **Videos a worker shows now play in Tower.app and Safari.** Files the tower serves say their length and answer
  byte ranges, which WebKit needs before it plays a video or a sound; before, they played only in Chrome (#560).

## v1.113.1

A fix, contributed by Carlos Bonetti (#557). Nothing to restart beyond the tower (`tower update` does it).

- **Picking text no longer moves the focus into the quote prompt,** so Cmd+C copies the passage you picked. Click
  into the prompt to ask; Enter, Esc and Send work as before.

## v1.113.0

Four library additions and a passage fix. Nothing to restart beyond the tower (`tower update` does it). API 1.171.

- **The library publishes four more names** an author needed and only the core could reach: `NO_KIT`
  (`/lib/layout.js`), `TermViewIo` (`/lib/terminal.js`), and `sectionsHtml` and `sectionLabels` (`/lib/markdown.js`)
  beside `sectionsOf`, so a document view of an extension's own splits and publishes sections as `tower/document`
  does. What `sectionsHtml` writes beyond the html that draws the sections is unspecified: don't parse it.
- **A pick in a shown html page no longer takes the keyboard back** when you click elsewhere before it settles
  (#554).

## v1.112.0

Quote to worker, contributed by Carlos Bonetti (#440, landed as #552). Nothing to restart beyond the tower
(`tower update` does it). API 1.170.

- **Ask a worker about a passage of a file it showed.** Select text in a markdown, text, code or html file a worker
  showed, type a prompt in the box that opens beside the selection, and press Enter: the worker gets the prompt with
  the passage quoted and its place in the file named (file and lines; code in a fence named by its extension). The
  box sends through the same queue as the composer, so a busy worker gets it when it is free. It comes from the new
  bundled `quote` extension; any extension can act on a passage with a command or a view on the `passage` subject.
  The tower page draws it; Tower 3D and The Week don't yet.

## v1.111.0

Files dropped on the new-worker dialog, contributed by Glauco Neves (#550). Nothing to restart beyond the tower
(`tower update` does it). API 1.169.

- **A screenshot dragged onto the New worker dialog lands in its First prompt.** As on a terminal, each file dropped
  anywhere on the dialog, or pasted on the prompt without plain text (a copied screenshot), is uploaded and its path
  typed at the caret, so Claude reads it as the file. A drop that misses the prompt no longer opens the file in place
  of the page. Files over 20 MB are refused in a toast. The tower page and Tower 3D both take it.

## v1.110.1

A fix. Nothing to restart beyond the tower (`tower update` does it).

- **An extension's collection reads its items.** A collection an extension declares under a dotted name, such as the
  roles example's `roles.prompts`, listed its items but couldn't open one ("Nothing at …"), and its titles showed as
  "…". The collection read route now takes the dot. Collections without one were never affected.

## v1.110.0

Waits can flash, a viewer setting contributed by Yuri Galindo (#544). Nothing to restart beyond the tower
(`tower update` does it). API 1.168.

- **Settings › Accessibility › Waits: Colour or Flash.** With Flash, every worker waiting on you that you haven't
  dismissed flashes until you answer or dismiss it: its sidebar row's outline and its lamp, a folded floor's count, the
  "waiting on you" chip and the rail; its window and its building's beacon on the skyline; its lamps in Tower 3D. When
  any are scrolled out of the sidebar's sight, an arrow at its top or foot counts them, in the loudest colour among
  them, and pressing it scrolls the nearest into view. Every flash blinks in step. Reduced motion flashes each once.
  Colour, the default, is unchanged.
- **For renderers:** the setting is `waits: '' | 'flash'` in `tower.prefs`, on every page's root as `data-waits`.

## v1.109.0

Worker roles, as a new example extension, and two launch additions any extension can use. Nothing to restart beyond
the tower (`tower update` does it). API 1.167.

- **Roles (`examples/extensions/roles`).** Give each worker a role: a default model and effort, a prompt of what it is
  for, and flags the tower reads. Pick a role in the new-worker form, or hire with `tower hire x.roles.role <name>`.
  A model or effort named on the spawn still wins. With `hireDefault` set, a hire that names no role takes that role
  and its model, so hires no longer inherit whatever `/model` last set; without it, hires launch as before. A worker
  whose role sets `hires: false` is refused at `tower hire`, with the reason. `tower x roles advisor` lists the workers
  on duty whose role is `consultable`, so workers ask whom to consult instead of remembering a name. The role is logged
  on the worker, so it holds through resumes. Prompts live in the floor's `roles.prompts` collection, and the folder
  ships starting ones for a coordinator, a worker, a reviewer and an advisor. **config**: add it by path with your
  roles (its README).
- **Launch contributors know a hire from your own spawn.** Their request now carries `hire` and `by` (the hirer's
  session), the same two the spawn gate gets. Resumes and forks carry `hire: false`.
- **Launch contributors can fill their own spawn fields.** `launch` may return `fields`: values for its own declared
  fields the spawn left unset, logged on the worker as if the spawn had set them. A field the spawn set wins.
- **`tower hire x.<cap>.<field> <value>`** sets an extension's spawn field, as the new-worker form does.
- **Fixed:** a spawn form field whose name holds a dot (`x.cap.a.b`) set the field `a`; it now sets `a.b`.
- **For contributors:** `docs/extending.md` teaches the `/lib/` library throughout, tells the deprecated modules once,
  and names a version only where the tower says it nowhere else. `npm run seating:update` regenerates the seating
  golden file, and the page boot test counts what the page sends instead of sleeping.

## v1.108.0

A new example extension, and hires that fail at start no longer hold up the worker that hired them. Nothing to
restart beyond the tower (`tower update` does it). API 1.165, unchanged.

- **Tab line, reminded (`examples/extensions/tabline-remind`).** Tab line with its workers reminded to keep their
  line. It provides the `tabline` capability, so it takes tab line's place with the same line, the same
  `tower x tabline` and the lines already written; turn tab line off or remove it, since both are refused while both
  provide `tabline`. Its `remind` setting (a floor's own value wins): `start`, the default, puts in the brief of every
  worker started, resumed or forked how to set its line and the line it carries over; `prompt` also reminds Claude
  workers at each prompt, through a hook in its plugin. Its workers keep their line when they go idle. Tab line itself
  is unchanged, the manifest-only example. Thanks, Glauco.
- **A hire that exits at start passes its hirer's turn at once.** A hired worker that exited before it was counted
  held its hirer, and every hire queued behind it on the same callsign, until the hire wait timed out. The wait now
  also ends once the hire's log holds its exit.
- **For contributors:** `test/served-exports.json` no longer carries library digests, which moved on nearly any
  shared-type edit; removing a served or library name without an API major still fails. Many tests now assert the
  structure they are about instead of exact prose or whole entries, and the midnight test crosses a local midnight
  again.

## v1.107.0

The host now runs the whole command the tower gives it, and the page stops pulling you back to a worker you moved away
from. Restart the tower with this release (`tower down tower`, then `tower up tower`); `tower update` does that for
you, and rebuilds Tower 3D. **Restart the host when it suits you** (`tower down host`, then `tower up host`): it ends
every running session, so pick a quiet moment. Until then your current host keeps working as before, and the page says
it is outdated. API 1.165, unchanged.

- **The host runs a spawn as the tower composed it (host protocol 5).** The tower now builds each session's whole
  command, its environment and its runtime, and the host runs exactly that. The host no longer reads `argv`, `env` or
  the plugin directory from the config, so it knows no Claude flags at all. Every environment still passes through the
  parent-session scrub in the host. A tower talking to an older host sends the old shape, so nothing breaks before you
  restart it. A client that writes the host's control socket directly must send `runtime`, `argv` and `env` once its
  host speaks protocol 5; the host refuses the old shape and says to restart the tower.
- **The page drops a lookup you moved away from.** Opening a link to an archived worker reads the archives first. If you
  click elsewhere, press Back, or open another tab of the same worker while that read is on its way, the page now stays
  where you went instead of jumping to the archived worker when the read lands. A link naming a worker no archive holds
  leaves you where you are, puts back the address, and says so in a toast.
- **Grid: a worker picker on gone-home cells.** A cell whose worker went home offers **Pick a worker** (and **New
  worker…**). The worker you pick takes that cell's place, and the rest of the grid keeps its order. Grid 2.5.
- **For contributors:** Tower 3D's stats poll runs as a machine on the shared `loop` and timers. `CheckResult`,
  `Outcome` and `RunStart` moved from `policies-legacy.ts` to `src/shared/api.ts`. `test/seating.test.ts` also checks
  against recorded expectations, so it keeps its reference once the bridge stops computing seats. The drafts
  extension's pictures are retaken.

## v1.106.0

Tower 3D seats its workers itself, and archive reads got faster. Restart the tower with this release (`tower down
tower`, then `tower up tower`); `tower update` does that for you, and rebuilds Tower 3D. No host restart. API 1.165, an
addition.

- **Tower 3D works out its own seats and gallery.** Each worker's desk and each floor's gallery come from the floor's
  whole history: the cards on the board plus the floor's archive. A worker keeps its desk until it leaves, across
  midnight and across reloads, as before. Tower 3D draws a board once every floor's archive is current for it, so a desk
  never jumps while an archive read is on its way. If a floor's archive can't be read, its workers show without desks
  and Tower 3D says why.
- **Archive reads arriving together share one build.** Reading several floors' archives at once, as Tower 3D does on
  every load, builds the system once instead of once per floor. Each read's answer is unchanged. On a tower with
  thousands of archived sessions, Tower 3D's first load now waits for the archives, and this takes back most of that
  wait: about a tenth of a second slower to open than v1.105.0, where it would otherwise be up to half a second.
- **For renderer authors:** `valueAt` and `failureAt` join `/lib/machine.js`: the value or failure a held read has
  for a key, when it is current for that key.
- **For contributors:** the core views' shared parts `frame.ts`, `item.ts` and `sections.ts` live in `src/shared/` as
  `view-frame.ts`, `view-item.ts` and `view-sections.ts`. `/x/tower/` now serves only the core's views.

## v1.105.0

Tower 3D draws every review thread with the page's own view, and a mistyped extension word says where it lives.
Restart the tower with this release (`tower down tower`, then `tower up tower`); `tower update` does that for you, and
rebuilds Tower 3D. No host restart. API 1.164, unchanged.

- **Tower 3D's review threads are the page's.** At a worker's desk, Reviews mounts the same thread view the tower
  page shows: write, reply, resolve and send notes as on the page, and a note's lines open in the desk's Changes,
  marked. The reader, which opens a checkout's thread from its pigeonhole, mounts it too. A note being written is one
  draft per checkout, wherever you write it. When a worker comes on duty while the reader is open, its head names that
  worker, and each note shows how its quoted lines stand among that worker's changes. "Go to its lines" then opens that
  worker's desk at the lines.
- **A thread with no worker opens live.** In the page's reviews tray, a thread whose checkout has no worker on the
  board opens as its live thread, with the note box, resolve and send, instead of the plain file. A thread whose
  checkout has a worker, on duty or not, still opens that worker's card at its Reviews tab.
- **An extension's word typed at the top says where it lives.** `tower limits` answers
  `"limits" is under tower x: tower x quota limits` and does nothing; `tower reviews` names `tower x reviews`. A word
  whose extension isn't running is named with its state. Words that are still aliases, such as `tower note`, run as
  before.
- **For extension authors:** reviews adds the view `reviews/checkout-thread`, on the extension's own `reviews.thread`
  subject: a checkout's thread, read as the worker on duty there.

## v1.104.0

Tower 3D runs on the tower's library, and its desk shows the page's own Changes. Restart the tower with this release
(`tower down tower`, then `tower up tower`); `tower update` does that for you, and rebuilds Tower 3D. No host restart.
API 1.164, an addition.

- **Tower 3D's Changes tab is the page's.** At a worker's desk, Changes mounts the same view the tower page shows,
  with reviews' note box under picked lines: the same diff, viewed marks, folds, picking by drag and notes. The tab
  now counts files viewed (`2/5`), as the page does. Switching tabs keeps your pick and note; closing the desk stops
  its reads.
- **Tower 3D says when the tower serves other code.** Opened on its own, it shows the same notice the page does,
  with a reload. Framed in the page, the page's notice covers both.
- **Tower 3D survives an extension being off or replaced.** It loads the drafts, quota and reviews clients the way
  the page does: one missing or replaced leaves its part empty instead of stopping the renderer.
- **For renderer authors:** `askTransitions` joins `/lib/cards.js` (provisional): the asks that began and ended
  between two boards. Tower 3D now builds one ES module per page that imports `/lib/` and `/x/` at run time, so it
  shares one instance of the library with the views and clients it draws, and the browser caches the library across
  loads. No renderer imports the core's source by path any more, and a check keeps it so.
- **For contributors:** Tower 3D's fixture boards (`?board=busy` and the others) are committed data,
  `renderers/tower3d/fixtures/*.json`, written by `npm run tower3d:fixtures`; a test fails when they differ from what
  the script writes, so a change to the bridge's offers regenerates them. Fixture pages run on the fixtures' own
  clock, 2026-10-04 15:00 UTC (`night`: 22:30), and refuse a `?at=` that disagrees.

## v1.103.0

Stability fixes, and a word to delete kept items. Restart the tower with this release (`tower down tower`, then `tower
up tower`); `tower update` does that for you. No host restart. API unchanged.

- **`tower x` words no longer hang on stdin.** A word that takes text on stdin read it whenever stdin wasn't a
  terminal, so run from a worker's Bash tool in a command that held a heredoc anywhere, it waited forever on a stdin
  that never ends (`tower x reviews resolve 3 && tower x reviews note <<'EOF' …` hung on the resolve). Stdin is now
  read only from a pipe or a file: a heredoc, `|` or `<`. A bare word reads nothing: `resolve` appends its mark alone,
  and a `note` with no body says it needs one. `tower keep` and `tower hire` with nothing given print their usage at
  once, rather than waiting or keeping an empty item. A program that runs a word with its text written to the child's
  stdin from node (`spawn`, `execFile`, `ctx.run`) hands it a socket, which isn't read: pass the text as a flag.
- **`tower unkeep <tag>…` deletes kept items.** One or more, by tag or id, across the floor's collections. Every name
  is checked first, and if any is unknown, shared or in a collection owned by an extension (a review thread), nothing
  is deleted and each reason is said. Deleted for good: nothing keeps a copy. Workers are told to delete an item only
  when the user said to, for that item.
- **Escape with a popover open** closes the popover and leaves the view as it is, instead of also going to the
  skyline.
- **`tower doctor` on a broken config** fails cleanly with its fix and exits 1, for any config `tower config check`
  refuses (`null`, `{}`, no `projects`, a bad port), instead of printing a stack. The checks that read the config say
  they wait until it is fixed.
- **Review notes on lines with no quote** read as unchanged while their file is among the changes, and gone once it
  isn't, instead of always "changed".

## v1.102.0

The Brief keeps what you are reading while its worker works. Restart the tower with this release (`tower down tower`,
then `tower up tower`); `tower update` does that for you. No host restart. API 1.163, by addition.

- **Earlier turns stay open.** A conversation opened whole ("earlier turns") was dropped on the next tool call or
  message, taking every message you had expanded in it and your place in the scroll. It now stays whole: each new read
  is joined to it, with no extra request, and it is read whole again only after turns came that neither holds. One
  that fails to read again falls back to its last turns and says why. In the page's Brief and Tower 3D's logbooks.
- **The answer you are reading stays unfolded.** The latest answer, shown in full, no longer folds to its start when
  the next turn arrives.
- **A running tool call keeps its height.** One opened while it runs shows what was last read of it until it is read
  again, not "reading the call…" on each redraw.
- **Show all stays in place.** Expanding a long message no longer scrolls the pane it sits in, which pushed the brief
  out of its frame.
- **For renderers.** `joinedWholes` and `withWholesRead` in `/lib/brief.js` and `/brief.js`: a conversation read whole
  joined to each later read, and the read step that keeps them. `expandedSaid` also counts the latest answer drawn
  whole (`data-said-whole`).

## v1.101.1

Tower 3D hires one worker at a time per floor. Restart the tower with this release (`tower down tower`, then `tower up
tower`); `tower update` does that for you. No host restart. API unchanged.

- **One hire in flight per floor.** Pressing E at a floor's open workstation while a hire there is on its way used to
  start another worker each time: a floor that cuts a worktree takes seconds to answer, and nothing showed meanwhile.
  Now the first press says it is hiring, the workstation reads HIRING until the new worker's desk shows, and another
  press, a hire on the carried note or the spawn dialog on that floor says it is already hiring. A hire that fails or a
  lost tower lets the floor hire again.

## v1.101.0

The page's view host is in the library, so another renderer can mount the page's views. Tower 3D confirms in the
library's dialog, counts asks and goes to them, and catches up with the page on a set of small behaviours. Restart the
tower with this release (`tower down tower`, then `tower up tower`); `tower update` does that for you. No host restart.
API 1.162, by addition.

- **A view host for every renderer.** `viewHost` in `/lib/view.js` mounts a view, its regions and its nested views. The
  page is its first user and behaves as before. Each mounted view's lifecycle is a machine: a view that throws is
  called no more and shows its failure, and a mount that settles after its timeout is closed. `docs/extending.md` says
  how a renderer calls it. Provisional.
- **`ask` in the library.** `/lib/chrome.js`'s `ask` carries its own dialog and look, framed or not, so a renderer
  confirms without declaring anything. Also in the library: `clientOf`, `seenMarker`, the Brief's `briefKey` and
  `keptWholes`, and the archive's held reads. All provisional.
- **A machine's state, awaited.** A loop's `until(pred)` resolves once its machine reaches a state, including when it is
  asked in the middle of a dispatch.
- **One archive read.** The page, its archive view and Tower 3D read a floor's archive through the same held read. A
  worker opened by link or hash still waits for the archive.
- **Tower 3D confirms in a dialog.** Send home, Let go, reap, Tidy, the worktree verbs, a shell's Kill and a kept item's
  Delete ask in the library's dialog instead of a second press. Each acts on the subject the question named, and says
  so when that subject left while the question was open. Verbs held in the world still take a held key.
- **Tower 3D and asks.** The HUD counts the asks you heed, the tab title counts waits and asks, a new ask shows a toast,
  and N goes to asks as well as waits.
- **Tower 3D catches up with the page:** limits read the default command's, and read-now reads that command. The
  quota probe line reads the shown account. The elevator and the directory count only the waits you heed. The key sheet
  lists only what runs. A desk's logbook reads again as its worker moves, a reopened Brief shows what it read before,
  and a terminal that ends gives way to the logbook.
- **Commands import their module by its whole address,** so a framed classic script's command reaches it in Chrome.

## v1.100.0

A chord on a worker's tab makes it a pane, a worktree git can't read says so, and a sandbox's `tower` floor reaches
nothing real. Restart the tower with this release (`tower down tower`, then `tower up tower`); `tower update` does that
for you. The jobs daemon's fix arrives when it next starts. No host restart. API 1.159, by addition.

- **Pane chords from data.** An extension's chord on a view of a worker's card makes that tab a pane, naming no extension
  in the core. Reviews now takes `Ctrl+Shift+4` on its own view, and the Files example takes `Ctrl+Shift+5`.
- **config:** `keys["reviews/thread"]` is the key for Reviews' chord. `keys["pane-reviews"]` keeps working as a deprecated
  alias until 2.0, and a key already in the file is unaffected. A first `config/set` on the old key is refused: write the
  new one. `pane-reviews` stays as a command with no chord, so a renderer that runs it from `commandOf` reads its chord
  through `panesOf` in `/lib/keys.js`.
- **Extension chords in a terminal** run before xterm sees them, so a chord that runs no longer also reaches the worker.
- **A worktree git can't read** is `unread` on the board, with its reason. It costs only itself, it never reads as clean,
  and Tidy and every verb that decides from cleanliness refuse it.
- **A sandbox's `tower` floor** is a clone under its root with a bare origin, so a cut, Tidy or discard reaches nothing
  real. It shows commits, never uncommitted work. An older sandbox moves onto it at its next `up`.
- **A config the tower can't read** is a config error wherever it is read, including one that goes unreadable during a
  worktree verb, which used to end the tower.
- **Failures with no boundary:** a slot, an extension's `start` or `halt` that rejects with no reason costs only itself,
  and a job's end stands when the log can't take it.
- **Reading a worker:** a question dialog and its answer read in a turn and in `tower agent`, as `asked:` lines.
- **pr-status** asks about every repo of a worker's worktree, and with more than one pull request each badge names its
  repo. The page copy recipe in `docs/extending.md` works again.

## v1.99.0

Reviews is an extension in its words and skills too, and a hung repo no longer stalls every floor. Restart the tower with
this release (`tower down tower`, then `tower up tower`); `tower update` does that for you. No host restart and no
config change. API 1.157, by addition.

- **Reviews' words.** `note`, `resolve`, `thread`, `send` and `review` live under `tower x reviews`, and its skills ship
  in its own Claude plugin as `reviews:review` and `reviews:threads`. `tower note` and the other old words still work
  and print the new form, and `/tower:review` still works when typed. All of them go at 2.0. A word takes a note's
  number as `2` or `n2`. A worker's review reads the author's whole conversation.
- **A hung repo costs only itself.** Each directory reads on its own, one repo holds at most six of git's eight places,
  and the first board waits three seconds at most for the machine's read. A verb such as Tidy or reap waits only for
  the read carrying its own ask.
- **`tower update`** fast-forwards a branch the release descends from instead of detaching it, and names any commits it
  leaves behind on a diverged branch or a detached HEAD. It refuses while the tower or jobs daemon runs from another
  checkout, naming that checkout and the command to run there. `tower up` warns in the same case.
- **Panes as data.** Pane commands carry their view, and `/lib/keys.js` gives one derived `PANES`.

## v1.98.0

A broken config no longer takes the tower down, and the library reaches the page, reviews, The Week and Tower.app.
Restart the tower with this release (`tower down tower`, then `tower up tower`). No host restart and no config change.
API 1.156, by addition. The fix for shells that ignore a hangup and the dated logs of the terms, jobs and host daemons
arrive when each daemon next starts.

- **One bad input costs only itself.** A config that is missing, empty or lacks a required key is said on the board and
  answers `config`, where it used to end the tower, and a worker going home on a broken config waits. A board listener
  that throws is logged and the next board reaches every listener. This also ends an intermittent death in the tower's
  own tests. An unborn worktree no longer fails its repo's read, and one with uncommitted files no longer offers a
  discard that could not work.
- **`tower down` asks first.** Bare `tower down`, while a session is mid-turn, names who would be cut off and refuses
  without `--force`. `tower down tower` is unchanged, and stays the way to restart the tower. A script running the bare
  form now needs the flag.
- **Kills and logs say what happened.** A shell that ignores its hangup is killed, and `/changes` on a checkout the floor
  no longer names answers `not_found`. Daemon logs are dated.
- **The library.** The page, the core views, reviews, The Week and Tower.app's attention page import only `/lib/`. The
  page has no static import of a bundled extension left: a replacement for quota or drafts that lacks its client file
  costs that file alone. `/x/tower/parts.js` is no longer served; take `viewCss`, `closeHtml`, `paintOnce` and `keyedTip`
  from `/lib/view.js`. `nextAttended`, provisional, takes `at` in place of `policies`.
- **`Ask.opens`.** An ask can name the view and subject its next-waiting jump lands on, so any extension can place one.
- **Words.** Policies and quota declare theirs under `tower x`, and the old words stay as aliases that print what to
  type. An extension's Claude plugin is a documented, tested door, and words with no guidance are a load warning.
- **`tower agent`** says when it left turns out and prints the command that reads them all, and that read runs oldest
  first with a hirer's brief named as the hirer's.

## v1.97.2

Sending home the worker on screen keeps it there, on its Brief with Resume. Reload the page to get it. No restart, no
config change, no API change.

- **A worker in view.** A worker that started before today no longer drops you on the skyline when it leaves the board,
  however it left: the head, the palette, its crew, or a kill from outside. The view looks it up in the floor's archive
  and draws that card, going home only if no archive holds it. This had been broken since v1.70.0, and it hit only
  workers that had outlived midnight.
- **A terminal that ends.** A Terminal tab you opened yourself moves to the worker's default tab when its terminal ends,
  rather than staying on a dead one. Pressing Terminal afterwards still shows the last screen.

## v1.97.1

One malformed first line in a session log no longer stops the tower. Restart the tower with this release (`tower down
tower`, then `tower up tower`); its first start folds every log again once, as after any change to the fold's code. No
host restart, no config change, no API change.

- **Broken logs.** A first line that isn't JSON, or isn't a session's header, now costs only that session: it shows as
  broken with the reason, and the tower, `tower ls` and new workers carry on, at start and while running. Nothing resumes
  such a session; restoring the line by hand brings it back at the next start. A `null` or `{}` line now breaks a log
  with a time and a reason, where one ended its fold silently and the other drew an invalid date.
- **Chips.** A chip with no fill of its own draws in ink rather than inheriting its surroundings, in every renderer that
  reads `/design.css`. The key sheet's legend chips go from faint to ink.
- `/conversations` answers `not_found` for a session with no floor, or whose project left the config, where it was a 500.

## v1.97.0

Extensions' settings now reach their client code on the board, so a client-only extension needs no server to read one.
Grid is the first to use it: its cells can flash while a worker waits on you, thanks to Yuri Galindo (#445). Restart the
tower with this release (`tower down tower`, then `tower up tower`). API 1.154, an addition. No host restart.

- **Settings on the board.** Each entry of `board.extensions` has `settings`, with its schema's defaults, and
  `floorSettings` for floors that set their own. `settingsOf` and `floorSettingsOf` of `/lib/board.js` read them, and a
  view hears a change in its `update`.
- **Grid's flash.** A cell can ring in its worker's colour while it waits on you. It is off until you turn it on: Flash
  on the grid's bar steps through off, steady and blink, and keeps the choice in the config, so it follows you to every
  browser. A floor's own value wins (`extensions.grid.settings.flash`).
- **A bad floor setting no longer takes the board down.** One value an extension's schema refuses on a floor replaced
  the whole board with an error. It is now a problem on that extension, and the floor reads the system's settings.
- **Reduced motion reaches pseudo-elements.** An animation on a `::before` or `::after` ignored it, the skyline's alarm
  beacon among them, which now runs once and rests lit.
- **The config holds no credentials.** Now a stated principle: an integration keeps its key in the script or command
  its settings name, as narrate's voice commands do.

## v1.96.4

Reading a worker's brief on a long session takes about a third of the time, and repeated reads grow the tower's memory
by about a third as much. Restart the tower with this release (`tower down tower`, then `tower up tower`); its first
start folds every log again once, as after any change to the fold's code. No host restart, no config change, no API
change.

- **Briefs.** A brief, a whole conversation and a tool call now parse only a log's hook lines, all they read from, and
  skip the terminal output that makes up most of a long log. What they answer is unchanged.
- **Log readers.** Reading a log walks its lines in place, with no array of every line held at once.

## v1.96.3

The board builds faster on a system with many session logs, about 40% at around a thousand, and the cost now grows
with the number of logs rather than its square. Restart the tower with this release (`tower down tower`, then
`tower up tower`). No host restart, no config change, no API change.

- **Resume chains.** Every card searched all sessions for each conversation it holds, and the board followed chains
  three more times per build. One index, built once per pass, now answers those lookups. The board, briefs and
  callsigns come out the same.

## v1.96.2

A worker that goes home no longer stays on duty when a notice arrives as it leaves, and typing stops republishing the
board on every key. Restart the tower with this release (`tower down tower`, then `tower up tower`). No host restart, no
config change, no API change.

- **Going home.** Any prompt cancelled a `tower home`, and nothing armed it again. A message or a cross-session notice
  delivered as the turn ended could leave a run on duty for hours. Only the user typing to a worker cancels it now; the
  worker answers anything else and goes when that turn ends, or goes without answering if it arrives first.
- **Typing.** `card.typedAt` moved with every key, so each key sent a whole board to every viewer, the flicker while
  typing into a worker. The card now carries it to 5 seconds. Waits still read the exact time.
- **Shell here defaults to ⌘J**, with ⌃\` still there for WSL. A `keys` entry of your own stays as it is.
- **`kb verify --since` follows the first parent**, so merging upstream into a fork no longer flags what upstream
  touched. A merged side branch's commits aren't counted either.

## v1.96.1

A command that ended just as its timeout fired no longer takes the tower down. Restart the tower with this release
(`tower down tower`, then `tower up tower`). No host restart, no config change, no API change.

- **The EPERM crash on macOS.** When the tower killed a timed-out or aborted command, macOS could answer `EPERM` for a
  process group whose leader had exited but wasn't reaped yet, and the uncaught error ended the tower. It hit anything
  run through `ctx.run`, extension checks and doctor checks. All the tower's group kills now share one helper that
  knows this answer.

## v1.96.0

An extension's verbs and reads are typed like commands. Restart the tower with this release (`tower down tower`, then
`tower up tower`): the new `tower x` reads what an older tower doesn't serve. No host restart, no config change, API
1.153 (additions only). The open page offers the reload.

- **`tower x <cap> <word>`.** Every verb is a word, by its name, and a read is one when it declares it. Flags come from
  the input schema: `--re 3`, a bare `--tell`, a repeated `--at`. A manifest's new `cli` key names what takes stdin,
  which fields are positional, what prints, and a word's usage. The CLI fills the caller, and the caller's floor as
  `project` unless `--project` names one.
- **Help and errors that say what to do next.** `tower x` lists capabilities and `tower x <cap>` their words. A missing
  flag shows an example, a wrong type names the field, an unknown word suggests the nearest.
- **The JSON argument is deprecated** and goes at 2.0. It still works, and says what to type instead. A door's word
  takes `--value`, and tabline clears with `--value ""`.
- floors, narrate and tabline teach the new form and need 1.153. reviews, policies and quota keep their words as they
  are for now.

## v1.95.0

Each Claude account gets its own limits. No restart beyond the tower's own (`tower down tower`, then `tower up tower`),
no config change, API 1.152 (additions only). The open page offers the reload. One `argv` command sees nothing change.

- **Limits per command.** With several named `argv` commands, `board.limits` has one entry each, in `argv`'s order, and
  the sidebar draws them all. Each reading names its command, and a turn's is its session's. The top-level limit fields
  stay as the default command's. In `/lib/board.js`: `limitsOf`, `defaultLimits`, `floorLimits`, `CommandLimits`.
- **The quota probe reads every command,** each on its own schedule, one at a time, with a failed read's fix naming the
  command. `quota/read-now` takes a `command`, and `tower probes run quota` says what it read. quota 1.1.
- **The weekly budget and `/stats`' `budget`, `weekly` and `outside` read the default command only,** so several
  accounts aren't mixed in one number.
- **`ctx.commands(runtime)`** gives an extension every command of a runtime. `ctx.runtime(runtime)` is its default, and
  refuses a runtime the tower doesn't know.
- **Quota, drafts and policies build on `/lib/` alone,** and policies owns its shapes. Tower 3D's node scripts load the
  library through `npm run tower3d:kit`.

## v1.94.0

The library: one surface for code outside the core, typed from outside the checkout. No restart beyond the tower's own
(`tower down tower`, then `tower up tower`), no config change, API 1.151 (additions only). The open page offers the
reload. This is the first wave of the road to 2.0: nothing you run changes, and what you build gets a contract.

- **`/lib/<module>.js`, 24 modules.** The names an extension or a renderer builds on, each with a `since`, held by
  checks on their shape, declarations, reach, runtimes and direction. `docs/extending.md` has the section.
- **The 28 served modules are deprecated.** `/cards.js`, `/panels.js` and their kin keep working until 2.0, and now
  answer with a `Deprecation` header. New code imports `/lib/`.
- **`tower types`.** Writes the library's declarations into your extension's `.tower/`, so it typechecks with no path
  into the tower's checkout. It replaces the hand-mapped `tower:*` paths; `tower:*.js` imports still work until 2.0.
- **Bundled clients keep `/lib/*`, `/x/*` and `/tower.js` as URLs,** in a checkout or out of it, so a `.ts` client
  outside the tower's folder imports them the same way. `/tower.js` runs once per page.
- **The six examples, autotidy and floors build on `/lib/` alone,** and each example's README says how to type a copy
  of it. Floors gains its pictures.

## v1.93.0

Narration pauses and resumes. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config
change, API 1.150 (unchanged). The open page offers the reload.

- **Narration pauses where it is.** The player gains Pause beside the speed and Stop; it holds the voice mid-chunk and
  turns to Resume, which goes on from there, in every player on the page at once. Pause listening and Resume listening
  in the palette do the same. It works with the voice command and the browser's speech; a memo that comes while paused
  waits its turn, and Stop while paused clears the pause. narrate 1.9. By @GlaucoNeves (#408).

## v1.92.0

Long-running work gets its own daemon, and floors can be added from the tower: a folder, a new project, or a
repository cloned by URL. No host restart and no config change. API 1.150 (additions only). A fourth daemon, `jobs`,
joins the host, terms and the tower: run `tower up` once after updating to start it (`tower down tower`, then
`tower up`, also restarts the tower on the new code). The open page offers the reload.

- **Jobs: a command run to its end, outside the tower.** The jobs daemon (`jobs.sock`) runs each job in its own PTY
  and alone writes `~/.tower/jobs/YYYY-MM.jsonl`: when a job started, ended (its exit code or signal) and was
  cancelled. It never logs a job's output or its `env`; its argv is kept with the log, so secrets go in `env`. A job
  outlives tower and extension restarts; restarting the jobs daemon ends what it runs, and a job it no longer holds
  reads as lost. Cancel and stop end the job's whole process group. `board.jobs` holds the jobs running or ended in
  the last day, `board.jobsUp` says whether the daemon answers, and `GET /jobs` reads them all. `job/start` and
  `job/cancel` start and cancel one, `GET /job/<id>/screen` streams its screen, extensions start their own with
  `ctx.jobs`, workers use `tower job start|cancel|list`, and a view draws a job's screen with the kit's terminal.
  Tidy archives the jobs log's closed months. `tower update` restarts the jobs daemon when its code changed and no
  job runs, and says so otherwise (#416, #417).
- **New floors from the tower: the bundled floors extension.** New floor, beside Floors and Stats, adds a floor for a
  folder already on the machine, starts a new project (a folder, a git repository and a first commit), or clones a
  repository by URL. The form explains the hub, where the floor's sessions start, and picks its other repos with
  the same folder browser; a floor's Repos view adds and removes them. A clone runs as a job, so it survives a tower
  restart, and the floor is added once it ends well. A clone that fails or is lost offers Remove (only the folder it
  made), Retry and Dismiss, and Watch shows a running clone's screen. Workers reach the same verbs with
  `tower x floors`. Built from Thiago de Gaspari's #391 (#415, #418).
- **An ask's title stays readable.** When its actions don't fit beside it, the title takes its own line above them,
  and the dismiss stays beside the title (#419).

## v1.91.1

A press on the sidebar is no longer lost to a board update that changes nothing in it. No restart beyond the tower's
own (`tower down tower`, then `tower up tower`), no config change, no API change. The open page offers the reload.

- **A click on the sidebar survives a board update that draws it the same.** The page rewrote the floors on every
  board, even an identical one, so a press held across that repaint fired no click: a floor's sign could stay folded.
  Now an unchanged sidebar keeps its elements and only its rows update in place. A board that changes the sidebar
  still replaces it, so a click can still be lost then; drawing each floor by key is the follow-up. This was also
  why `test:page-boot` failed about one run in three on Linux CI; it now says when the click didn't unfold the floor
  (#413).

## v1.91.0

The tower can write its own config, through four checked verbs, and the page has a place for commands about no one
floor. A folded floor's counts read in one tone on every floor. No restart beyond the tower's own (`tower down tower`,
then `tower up tower`), no config change, API 1.147 (additions only). The open page offers the reload.

- **The config is written through the API, checked.** `config/add` adds a key the config doesn't hold yet,
  `config/append` pushes onto an array (a value already in it answers `unchanged`), and `config/set` and
  `config/remove` replace or delete a value only while it is still `was`, the value the caller read, so an edit never
  overwrites a hand edit at its key. Every edit is refused when it would give the config a problem `tower config
  check` names, a warning included, that it didn't have; problems already there don't hold it back. `GET /config`
  reads the file as it holds it. The tower writes the file as JSON indented by two spaces, beside its real path, and
  reads it again at once; a config that is a link is now also watched in its target's folder, so hand edits there
  are seen. `config` is now a reserved name: a user extension called `config` is refused until it is renamed. Started
  by @gasparitiago (#391, landed as #409).
- **`board.sign` on the tower page:** commands about no one floor, as icons beside Floors and Stats. It takes no room
  when no extension adds one. By @gasparitiago (#391, landed as #410).
- **A folded floor's count numbers take the page's ink,** not the floor's tint, so they read alike on every floor
  (#411).

## v1.90.0

Narration reads at the speed you pick, the grid starts a new worker in a cell, and ⌘↩ in the new-worker dialog no
longer beeps in Tower.app. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config
change, API 1.146 (additions only). The open page offers the reload.

- **Narration has a player with a speed menu.** While narrate reads, a player at the bottom right says what it reads,
  with the speed and Stop. The speed opens a menu of 0.5 to 2×, and a pick speeds up the part sounding at once,
  documents and memos alike. It is kept per viewer in `tower.store` (`narrate.speed`), so every page of yours reads at
  it. Read faster and Read slower in the palette step along the same speeds. A memo said mid-reading stands its own
  player above the reading's. narrate 1.8. By @GlaucoNeves (#395).
- **New worker… on the grid's Add worker menu.** The grid opens the tower's new-worker form and puts the worker it
  starts in a new cell, while the page stays on the grid. Views reach the form through `kit.spawn(on)`, which
  resolves with the started worker's id, or with nothing if the form closes without one. The new-worker dialog now
  says when it was dismissed (`SpawnIo.dismissed`, optional). grid 2.3. By @GlaucoNeves (#396, landed as #401).
- **⌘↩ in the new-worker dialog no longer beeps in Tower.app.** The dialog started the worker but left the key
  uncancelled, so WebKit handed it back to macOS, which beeped. By @GlaucoNeves (#397, landed as #406).
- CI: the required check runs on Linux. Tower.app's Swift typecheck runs on a Mac only when `apps/macos/` changes,
  also required. A tag still runs every check on macOS. Headless Chrome gets 30 s to start, and says why when it
  fails (#400, #403, #405).

## v1.89.3

⌘V pastes into a terminal in Tower.app again on macOS 26. No restart beyond the tower's own (`tower down tower`, then
`tower up tower`), no config change, no API change. The open page offers the reload.

- **⌘ shortcuts reach the app's menus from a terminal.** On macOS 26, WebKit fires a keypress for ⌘V, and v1.89.2
  cancelled every keypress on the terminal's textarea, so Edit > Paste never ran. A keypress with ⌘ held, or Ctrl
  without Alt, is now left to the browser. Windows' AltGr (Ctrl with Alt) still types its character once. By
  @CarlosBonetti (#393).

## v1.89.2

With Caps Lock on, a double space in a terminal is two spaces on a Mac. No restart beyond the tower's own (`tower down
tower`, then `tower up tower`), no config change, no API change. The open page offers the reload.

- **Keys a terminal sent no longer stay in its hidden textarea.** xterm.js sends capitals (with Caps Lock on), spaces
  and punctuation on keypress, but WebKit also typed them into its textarea, where macOS's text substitutions could
  rewrite them. "Add period with double-space" swallowed the second space. The keypress is now cancelled once
  xterm.js has sent it. Composed text, such as dead-key accents and input methods, still passes through (#389).

## v1.89.1

Typing in a terminal on a Mac with inline predictive text on no longer inserts text you didn't type. No restart
beyond the tower's own (`tower down tower`, then `tower up tower`), no config change, no API change. The open page
offers the reload.

- **macOS inline predictions no longer act on a terminal.** xterm.js keeps capitals, spaces and punctuation typed
  with Caps Lock on in its hidden textarea until Enter. macOS's inline predictions completed those words, and xterm.js
  sent each replaced value whole, so parts of the prompt reappeared in Claude's input. The textarea now carries
  `writingsuggestions="false"`. Other macOS substitutions, such as the period after a double space, can still reach
  it (#387).

## v1.89.0

Two clients on one worker's terminal no longer fight over its size. No restart beyond the tower's own (`tower down
tower`, then `tower up tower`), no config change, API 1.145 (additions only). The open page offers the reload.

- **Only acting on a terminal takes its size.** Claude Code turns on mouse tracking, so the pointer passing over a
  terminal, even in a background window, sent motion reports. Every client's xterm.js also answered Claude's terminal
  queries. Either one let a watching client resize the PTY, and two clients at different sizes traded it back and
  forth. A client now takes the size only on a key, a pointer press, a paste or a drop on that terminal. A watching
  client sends only scrolls and focus reports, so Claude's queries are answered once, by the client that holds the
  size. A reconnect, focus or reload never takes it. The terminal machine's `typed` no longer takes the size from a
  watching view, and its new `pressed` and `wheeled` events do: input that wasn't the user's taking the size was the
  bug, not the contract (#385).

## v1.88.1

A hire whose worker exits at once is answered and counted. No restart beyond the tower's own (`tower down tower`,
then `tower up tower`), no config change, no API change.

- **A hired worker that exits right away no longer reads as refused.** The fact naming who prompted a spawned worker
  was written to its log after the spawn. When the worker exited at once, as on a failing launch flag, the host
  refused that write while it flushed the exit. The hire then answered `refused` though the worker ran, and went
  uncounted. The fact is now part of the spawn itself, so it is also never logged after the worker's first prompt
  (#383).

## v1.88.0

An open page now says when the tower it runs against was updated, and the version sits under the logo. No restart
beyond the tower's own (`tower down tower`, then `tower up tower`), no config change, API 1.144 (additions only).
Reload open pages once after the restart. From this release on, the page says when to reload.

- **The page offers a reload when the tower's code changed.** After a restart on new code, an open page kept running
  its old code: only its stream reconnected. Each `/board` message now carries `served: {id, version}`, and
  `tower.js` exposes `tower.stale()` and `tower.onStale(fn)` to any renderer. The page shows "The tower was updated",
  with Reload and a ×, and a palette entry. It never reloads on its own (#381).
- **The running version under the logo.** It is read from `git describe`, and a click copies it (#381).
- **Copying works over plain http at a LAN address.** The page's copy needed a secure context. It now falls back
  when there is none (#381).
- **A child that exits before reading its input no longer ends the tower.** An extension's `ctx.run`, or a
  policy's `check`, whose command ignored its stdin could crash the tower with `EPIPE` (#379).
- **A worker's new worktree no longer reads gone for a moment.** The board could judge a just-cut worktree against
  a git read taken before it was cut. A card now uses only reads whose facts were read after its session started
  (#378).
- **Unhashed responses revalidate or aren't kept.** `/tower.js`, `/design.css` and the unhashed modules answer with
  an `ETag`, so a reload over a slow link is a 304. Every other unhashed response is `no-store` (#376).
- Docs: install with `git clone --single-branch`, which skips the PR screenshots' branch (#377). Contributors' agents
  install a worktree with `npm ci` (#380).

## v1.87.1

The page works when opened over plain http at an address other than `localhost`, such as a LAN IP named in `hosts`.
No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config change, no API change. Reload
open pages once after the restart.

- **Grid and shelf pages draw over plain http at a LAN address.** Browsers offer `crypto.randomUUID` only on https or
  `localhost`, so a page opened at an address like `http://192.168.0.6:4317` couldn't mount the grid or frame a shelf
  page. Both now take their random ids from `crypto.getRandomValues`, which works everywhere (#374, by Vitor Aderaldo).

## v1.87.0

Put a floor's crews in the order you want to check them, and a resumed worker keeps its place. No restart beyond the
tower's own (`tower down tower`, then `tower up tower`), no config change, API 1.143 (additions only). Reload open
pages once after the restart.

- **Drag a floor's crews into your own order.** Hover a crew's top worker in the sidebar and its lamp turns into a
  grip: drag it to move the whole crew, or focus it and press ↑ and ↓. A line shows where the crew lands, and Escape
  puts it back. Only the grip starts a drag, so badges, verbs and the row click as before. The order is yours, kept per
  browser like the rest of your view: new workers join at the end, a crew's hires stay in the order they were hired,
  and ⌥↑/⌥↓ step through workers in your order, on the page and in Tower 3D. Renderers read it through `crewTreeIn`,
  `dutyOrderIn` and `neighboursIn`, and write it with `orderMoving` (#372).
- **A resumed worker keeps its place.** Resuming a worker used to move it, with its crew, to the bottom of its floor:
  crews now go by when each worker first started (#372).

## v1.86.1

Terminals keep up with fast typing on a busy page, a terminal opens at the size it was drawn at, and the page loads
each module once. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config change, no
API change. Reload open pages once after the restart.

- **Typing no longer lags behind on a busy page.** Keys typed while the previous one is still being answered go
  together in one write, so a page busy drawing several terminals no longer echoes a fast-typed line one character at
  a time. Enter, Ctrl+C and escape-led keys are still sent alone (#368).
- **A terminal opens at the size its screen was drawn at.** A terminal opened right after another viewer resized the
  session could open at the old size and draw wrapped lines until the next resize; an ended session's last screen had
  the same race (#369).
- **Each module loads once per page, and reloads are faster.** Every source file a page reaches is served once at its
  own URL, named by hash in an import map and cached for good, so the page and its views share one instance of each
  module (two copies of the same module could ignore each other's state). A reload fetches only what changed. A view
  that no longer loads against a newer tower says so and offers a Reload (#370).

## v1.86.0

Debt wave A from the complexity audit: renderers agree on layouts and badge order, `tower doctor` checks the Claude
your config runs, an extension's `ctx.read` of a core file works, and dead code goes. No restart beyond the tower's
own (`tower down tower`, then `tower up tower`), no config change, API 1.142 (additions only).

- **Tower 3D refuses a config layout the check rejects.** A region whose `renderers.<r>.layout` entry fails
  `tower config check` is drawn by its default in Tower 3D, as the page already did. Both renderers share the rule:
  `usableConfigLayout` and `layoutKey` in `/views.js` (#363).
- **A worker's badges come in one order everywhere.** Its sidebar row, its floor's section and a showing's head and
  tab rank badges as its head does, and every region takes only the kinds of action it holds (`heldActions` in
  `/cards.js`) (#365).
- **`tower doctor` checks the Claude your `argv` starts.** Each binary the config's commands name is checked, labelled
  by its key, instead of `claude` on PATH; a binary that isn't executable fails with its fix instead of crashing the
  doctor (#364).
- **Launch contributions are checked against the command a session runs**, not the first in `argv`. A session's
  launch is read from one place, and its `--name` and `--resume` can't be shadowed by flags the config's command
  passes (#364).
- **An extension's `ctx.read` of a core file read works.** Reading a shelf, collection or shown file, or a legacy
  read, threw a `TypeError` instead of answering; core reads now answer as data, so HTTP and `ctx.read` take one path
  and the caller's chain is kept. A file that isn't text is refused as `invalid`, naming its HTTP path (#366).
- **`tower init` writes no collections into a first config**, and code and layout nothing read are gone, among them
  the page's `item.row` region, which was declared but never drawn: a layout naming it now fails the check (#362).

## v1.85.1

A terminal whose worker ends while it is open goes read-only. No restart beyond the tower's own (`tower down tower`,
then `tower up tower`), no config change, no API change.

- **No more `No live session` toasts after a worker ends.** A terminal open on a worker that ends (sent home, or
  stopped some other way) turns read-only, as a past session's terminal opens. Before, it stayed writable, and one
  still mounted out of sight (a worker the page keeps drawn after you leave it, a grid cell) tried to resize the
  ended session on every window resize or return to the tab, toasting `No live session "<id>"` until a reload (#359).
- **A session that has just exited opens read-only.** A terminal opened in the second after its session exited could
  open as live and take its size, raising the same toast (#359).

## v1.85.0

Sessions under several Claude commands, such as a work and a personal account, and a new example extension, pr-status.
**host restart** (protocol 4), **config** (`argv` may name several commands, a project's `command`), API 1.141
(additions only).

- **Named Claude commands.** `argv` in `config.json` can name several commands by key
  (`{"claude": ["claude"], "work": ["claude-work"]}`). Each is an executable on PATH, typically a small wrapper that
  sets a Claude config of its own (another account, say) and execs `claude`. A project's `command` picks its floor's
  default, the New Worker form offers a picker when there is more than one, and the spawn API takes `command`. A
  session's header names its command, and a resume or fork starts under it, so a conversation stays in the account
  that holds it. A plain array `argv` works as before. An unknown command fails clearly: `tower config check` fails
  a project naming one, the spawn API refuses it, and a resume whose command left the config refuses and says what
  to restore. By @raphalupi (#354).
- **Restart the host before naming commands.** A named command needs host protocol 4: until the host restarts, the
  board marks it outdated and a spawn that names a command is refused, saying so. With a plain array `argv`, nothing
  changes until you restart.
- **pr-status, an example extension.** A badge on each worker in a worktree names its branch's pull request and where
  it stands (open, draft, merged, closed), with its review, and a second badge while its checks fail or still run.
  It asks GitHub through `gh`, one GraphQL query per host for every due branch, as a worker ends a turn and on a
  backoff otherwise, and shows a pull request only when it is the branch's own. Off until the config names it:
  `"extensions": { "pr-status": { "path": "<tower>/examples/extensions/pr-status" } }`. By @CarlosBonetti (#353).
- **An offered badge draws its label in its own tone,** not the card's around it (orange inside a working card)
  (#353).

## v1.84.1

Terminals take dead keys in Firefox. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no
config change, no API change.

- **A dead key types once in Firefox and Zen.** On a layout with dead keys (Brazilian, US International), an accent no
  longer arrives twice in a terminal (`macarrão` was `macarr˜ão`, `I'm` was `I'm'`), and a lone `'` or `~` erases
  with one Backspace. Chrome and Safari type as before. By @viniciusborges23 (#350, #355).

## v1.84.0

A worker whose worktree is gone resumes. No restart beyond the tower's own (`tower down tower`, then `tower up tower`),
no config change, API 1.140 (additions only).

- **Resume restores a gone worktree first.** A worker whose worktree was removed, by Tidy, autotidy or by hand,
  resumes again: the resume recuts the worktree under its old name from what git still holds (its lost folders, its
  kept branch, or, once its work landed and its branch was deleted, a fresh cut from origin's default branch). Only a
  checkout that can't come back, such as a lost one on a detached HEAD, stays unresumable, with the fix named. While
  the resume runs, it holds the worktree, so Tidy can't remove it again before the worker is on duty (#349).
- **The worker is told in a first message.** A resume that restored a worktree says so in its prompt: which restore
  ran, from where and at what commit. Without a prompt of yours, the worker answers briefly and waits for you; with
  one, the note comes first in the same message. `--resume` keeps a conversation's first system prompt, so the note
  can't travel there. The Resume buttons say so before you press them (#351).
- **A worktree with a folder missing reads lost, whoever is in it.** It offers Recut, and Prune only while nobody
  is in it; the API refuses a prune under a worker. It is no longer offered as a worktree to join (#349).

## v1.83.1

Two fixes to a worker's head. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config
change, no API change (1.138).

- **Scrolling tabs keep their scrollbar clear of them.** In the scroll form, the tabs keep a focus ring's room on
  each side, with the track below it, and the thumb shows only while the pointer is over them or one holds focus.
  A full head lends its bottom padding to the ring and track, so it is no taller than without them. A grid cell
  lends none, so there the room is matched above the tabs, which stay level with the pane commands' tabs (#347).
- **The status pill is as wide as its time.** It no longer reserves room for "59m 59s" after a short time such as
  "2d". A time gone by pads its second unit (`4m 05s`, `3h 07m`), so a ticking count changes width only when it moves
  to a new unit or gains a digit; the CLI, the brief and Tower 3D write it the same way (#347).

## v1.83.0

What the tower does when extension contributions outgrow their space. No restart beyond the tower's own (`tower down
tower`, then `tower up tower`), the renderer API 1.137 → 1.138 (additive, no major), no config change (the new `layout`
keys are optional). **One removal under a minor:** an extension can no longer lay out a renderer's region (first entry).

- **Regions choose how they overflow** (API 1.138): a region declares the forms it can be drawn in, and the user picks
  one per region through `renderers.<name>.layout` (#330).
  - Four forms: `menu` (what doesn't fit goes behind a button), `count` (a fixed number drawn, "+n" for the rest),
    `wrap` (everything, onto more rows) and `scroll` (a sideways strip). A region's `renderer.json` lists the ones it
    offers (`Region.overflows`), the first the default. A layout entry takes `overflow`, `pinned`, `unpinned` and the
    budgets `lines`, `badges` and `actions`. A region that declares no `overflows` offers no choice.
  - Pins are a union across layers: the viewer's, then the config's, then the renderer's, less what a higher layer
    unpins. A stale `unpinned`, one nothing below pins any more, is dropped as it is read. A pin un-hides only where it
    stands.
  - **An extension lays out only its own regions.** Its layout of a region a renderer declares is warned on the board
    and by `tower extensions check`, and dropped: a manifest that hid a tab of `card.panes` stops doing so (no bundled
    or example manifest did). A manifest that names a verb, a command or a view alike is refused (one id space), and
    its layout takes no user keys.
  - `tower config check` and `GET /renderers` (`layoutProblems`, per renderer) say what a layout asks that a region
    can't do: a form it doesn't offer, a budget it doesn't use, a pin it doesn't hold, a region nobody declares.
    `tower extensions check` says which form each region draws an extension's contributions in, and how to keep one
    in place.
- **Ranking is shared code** (API 1.138): `/cards.js` serves `actionId`, `lineId`, `rankedActions`, `rankedBadges`,
  `rankedLines`, `exemptionsOf`, `offeredIds`, `isFresh` and `headRanked`; `/views.js` serves `fill`; `/viewer.js`
  gains `Viewer.seen`, `seenOf` and `sawAll`. A renderer that draws extension contributions should import these rather
  than order them by hand.
  - Badges rank by severity, actions and lines by pins first, then board order. A worker's exemptions and a heeded
    wait's Dismiss are never ranked away.
  - `fill(widths, room, menu, was, margin)` says how many ranked items fit in place, with hysteresis so a width that
    jitters doesn't flip an item in and out.
  - **The new dot:** an action an extension offers and the viewer hasn't seen carries a dot, until it is run, pinned,
    listed in the menu, or drawn in place in a focused window. What the viewer has seen is kept in `tower.store`
    (`actions.seen`), shared by the page and Tower 3D. A dot never reorders anything.
  - A projected line (tabline's) counts as a line, so it lands and a pin of it is offered.
- **A worker's head tucks what doesn't fit behind ⋯** (#331, #337, #341, #343): the page's `card.head` offers `menu`
  first, then `wrap`.
  - The head keeps its callsign, status with its time, context and cost at every width, and takes its density from its
    own width, not its scale: a grid cell and a narrow window look alike. The place line and the extensions' lines
    sit on a row of their own, and the timer reserves its width so the 1 s tick never moves the head.
  - It draws what fits one row, in rank order, and the rest goes behind ⋯, which keeps room for its count and its dot
    (a severe tucked badge, else a new tucked action). The core verbs tuck last. The `badges` and `actions` budgets
    cap what is drawn in place; `0` leaves only the pinned.
  - The menu lists the tucked verbs, the dangerous ones after a separator (Send home still asks first), then the
    tucked actions in rank order. It is a new `/menu.js` any region can reuse: choices, items that keep it open, and
    hooks on opening and closing.
  - **A one-time New section:** the first time ⋯ opens after actions were tucked that the viewer hasn't seen, they are
    listed first under "New" and marked seen. From then on the menu is in rank order.
  - **Pin to the head:** ⋯'s footer turns the list into checkboxes, actions and lines apart, a line named by its text.
    A pin the config makes says so; unchecking it writes the viewer's `unpinned`, and checking it again only drops
    that. Pinning is seeing.
  - Under `menu`, the lines show their `lines` budget (default 1), and at compact the top-ranked line takes the place
    line's slot; the rest go to the menu's header. A region marks what it fills `data-overflow="<form>"`
    (`docs/extending.md`).
  - At compact, Resume, Let go and Send home are icon buttons. They have glyphs of their own, `ICON.letGo` (an unlink)
    and `ICON.sendHome` (a robot under a roof), in `/icons.js`.
  - The page says a layout's problems in the sidebar and draws the affected region by its default.
- **A worker's tabs: scroll, menu or wrap** (#333, #336, #338, #344): `card.panes` offers `scroll` (the default),
  `menu` and `wrap`.
  - `scroll`: the tabs a pane chord opens (Terminal, Brief, Changes, Reviews) stay put, and every other tab, extension
    views included, scrolls with the showings behind a visible edge. `order` applies within those two groups. The row
    is as tall whether or not anything scrolls.
  - `menu`: the tabs that fit are drawn and the rest are listed behind "+n ▾", which says how many. The pane tabs and
    the open tab are always drawn, and a tab picked from the menu is drawn last. In a tight row the open showing
    shrinks and a label keeps a letter.
  - `wrap`: every tab in `order`, onto as many rows as it takes.
  - In every form the showings come after the views, and a tab row keeps focus through a redraw. A tab strip no
    longer adds its scroll and wheel listeners on every board (one wheel tick scrolled a strip once per board).
- **The sidebar's rows draw by count** (#332): a worker's row (`card.row`) draws one line and one row of badges
  however many extensions add, with a "+n" whose tip lists what was left out. The `lines` and `badges` budgets (1 and 2
  by default) and pins apply, and a pinned line is drawn whatever the budget. `wrap` stays an option.
  `drawCount` and `moreOf` (`renderers/page/added.js`) draw any region's ranked items in this form.
- **Tower 3D honours the layout** (#335, #339): its desk (`card.desk`) and the logbook's conversation head declare
  `wrap` and read their own layers (its `renderer.json`, the config, the viewer's `layout.tower3d`). Badges, lines and
  verbs come ranked, with pins, hides and the new dot. A config change reaches it on a reload, the viewer's on the
  next board; pins made on the page do not reach it.
  - **Fix:** a destructive extension verb arms on a first press and runs on a second. The arm was keyed by the verb's
    place on the desk, so a changed board (and now a pin or a hide) could put another destructive verb there, drawn
    armed, and the second press ran it. The key is now the action itself: a press confirms only what was armed. A unit
    test holds it.
- **`tool:stress`** (#329): stages a crowd of extension contributions on a sandbox and takes the same scenes of the
  page (full, narrow, grids of 2, 3 and 4, in light and dark), so work on a region that fills up has a fixed "before".
  `npm run tool:stress -- gen …` writes the crowd and `shots` takes the scenes; it refuses unless pointed at a sandbox.
  The scene runner it shares with `tool:extension-shots` is now `scripts/scenes.ts`.
- **`tool:webkit` holds its page visible**: its window was never on screen, so WebKit held the page hidden and no
  animation frame ran. It is visible as Tower.app's is, and presses Home and End.
- **Polish** (#345): a worker's head no longer says `claude <version> untested` (the sidebar's status line and the
  details still do, and so does Tower 3D's desk); a grid cell's worded act is a plain button with its padding, not an
  icon button; the pin list groups actions and lines apart.

## v1.82.0

A file dropped or pasted on a terminal reaches it as its path. No restart beyond the tower's own (`tower down tower`,
then `tower up tower`), the renderer API 1.136 → 1.137 (additive, no major), no config change. Thanks to Vinicius Borges
for the feature (#316).

- **Files on a terminal** (API 1.137): drag a file from Finder or Photos onto a terminal, or paste a copied image, and
  the session gets the file's path, as a native terminal pastes a dropped file's path. Claude shows a pasted image as
  `[Image #1]`; a shell gets the path. Every terminal takes files: the page's sessions, its shell dock and Tower 3D. A
  paste that carries plain text stays a text paste (#326).
  - The new `upload` verb copies the file to the user's own folder in the machine's temp folder
    (`$TMPDIR/tower-uploads-<uid>/`, mode 0700), named by its content, and answers the path. From another machine, the
    file lands on the machine the sessions run on.
  - Files up to 20 MB (`UPLOAD_LIMIT`, `src/shared/uploads.ts`); a larger one is refused with its size. The largest
    request body the tower reads rises from 8 MiB to 28 MB to fit it.
  - `/term-view.js`: `TermViewIo` gains an optional `upload`; a renderer that passes none takes no files.
  - `npm run drive -- … --drop <file>` drops a real file through Chrome's input.

## v1.81.0

The Brief reads whole turns and carries a chat box's place, the sidebar stops naming extensions, and a prompt typed from
outside the terminal is checked against the composer. No restart beyond the tower's own (`tower down tower`, then
`tower up tower`), the renderer API 1.131 → 1.136 (additive, no major), no config change (the chat example is opt-in).
**One changed behavior:** `submit` refuses more often (see its entry).

- **The Brief reads whole turns** (API 1.133): a turn shows Claude's words between tool calls, one line per tool call
  (the tool, what it did, how it ended) and the messages it sent, besides its prompt and answer (#319).
  - A tool call opens to its input, the permission check it met and its error; five or more in a row fold to a count
    that names how many failed, were denied or stopped. A conversation with more turns than the brief shows offers
    "earlier turns". Tower 3D's logbook draws the same through `/brief.js`.
  - Two reads: `GET /conversations/<id>/<conversation>` (every turn) and `GET /conversations/<id>/tool/<call>` (one
    call's input, check, outcome and error), as `tower.conversation` and `tower.toolCall`. `Turn` gains `steps` and
    `session`, `Brief` gains `earlier`.
  - `said` gains side `step.<n>`, so narrate's Listen reaches Claude's words mid-turn and the messages it sent.
  - No host or mod change: the session log already held it all.
- **Submit at the prompt** (API 1.134): `POST /submit/at-prompt {id, text, by?}` and the card verb `prompt` type only
  when the worker sits at its prompt with an empty composer (#321).
  - It refuses `not_at_prompt` or `composer_holds` as the call arrives, and `moved` (409) when the status moved or
    someone typed while it pasted; the text then waits, visible, in the composer. The fold keeps `heldSince` and counts
    typed inputs to know when the composer holds text.
  - **Changed behavior:** `POST /submit` and `tower submit` now refuse `not_at_prompt` while the worker is
    `needs_input`, `blocked` or `booting`, and when its session isn't running. Text that used to be typed into a
    question or a startup screen is refused instead; answer a dialog with `POST /keys` or in the
    terminal. `submit` still queues while Claude works.
  - `tower submit` goes through the tower's `submit`, naming the sending worker in the target's log, instead of
    writing to the host.
  - Text starting with `/` or `!` (leading whitespace ignored) runs in Claude's composer as a command, so
    `submit/at-prompt` refuses it `not_plain` (API 1.136, #324). `submit` is unchanged.
- **A composer outside the terminal** (API 1.135): the page's `card.composer` region sits at the foot of the Brief,
  under its latest turn, outside the scroll (#322).
  - The foot draws its view at its natural height up to the smaller of 320px and 40% of the Brief, then scrolls inside,
    and keeps a reader who was at the end there. With no view, no room is left.
  - A region holding one view picks it again on every update and hides while it has nothing to draw. Tower 3D declares
    no `card.composer` yet.
  - **The `chat` example extension** (#323): a chat box in the Brief for people who would rather not type into a
    terminal. ⌘⏎ sends (Ctrl+Enter elsewhere; `keys.submit` rebinds it) and Enter is a newline. Send is enabled only
    while the card offers `prompt`, otherwise the line under the box says why. A refusal leaves the text, the draft
    is kept per worker across a reload, and text starting with `/` or `!` is held back with "Plain text only". Copy
    `examples/extensions/chat` to use it; no server code, no config.
- **A running worker always offers the Brief** (API 1.136): `brief` was offered once a conversation was saved; it is
  now offered while the worker runs, and after it ends while it has conversations. A fresh worker's tab says "no
  conversation yet" (#324).
- **The sidebar stops naming extensions** (API 1.132): the page read policies, reviews and drafts by name in four
  places; each now reads what the extension declares (#317).
  - `Ask.hint` is more about an ask in words, drawn on hover. A policy's offer is an ask like any other: its title
    opens the policy's document, and Accept is the ask's verb. Policies requires tower 1.132.
  - A policy run on its worker and "reviews X" on a reviewer are badges from the policies and reviews extensions' card
    folds.
  - The floor's `floor.sign` region holds commands drawn as icons; drafts contributes its new-draft pencil there, and
    `floor.section` no longer holds commands.
  - An offer's title no longer truncates to its first letters. Accepting an offer no longer toasts or selects the new
    worker.
- **Leftovers from the extension READMEs** (#315): a worker's brief mentions keeping drafts only where drafts is on
  (drafts' own server adds the line), the palette draws again when a draft's title arrives while it is open, the shots
  tool takes `$VAR`s in every step, clicks the first match with a box and fixes the sandbox's callsigns, the handbook
  gives the shape of a policy's `hire.cut`, and the kb is corrected where it disagreed with the code.

## v1.80.0

The tower runs on Windows through WSL 2, contributed by @amandamachadodev. No restart beyond the tower's own (`tower
down tower`, then `tower up tower`), the renderer API unchanged, no config change.

- **WSL 2** (#313): the tower runs on Linux under WSL 2 as on macOS. What differs is one record per platform
  (`src/platform.ts`, decision `platforms`): procps's `ps e` for BSD's `ps -E`, the doctor's install fixes, and
  `explorer.exe` (with the path through `wslpath -w`) for opening the browser and revealing a file. Native Linux is
  not claimed yet: `tower doctor` fails it.
  - A leftover is `orphan` when its parent is outside the host's process tree, whatever adopted it (launchd, WSL's
    init relay, a subreaper). On macOS this marks the same processes as before.
  - `tower doctor` names the platform and checks `lsof`.
  - Under WSL, keep the checkout in the Linux filesystem (`~/…`), not under `/mnt/c`.
- **Extension READMEs** (#312): the README standard requires only an extension's title line and what it adds, and
  allows an example run in place; the bundled READMEs say only what is true and recommended for each.

## v1.79.0

Narrate reads a whole document and says workers' memos aloud, extensions guide the workers that use them, commands draw
as icons, and every bundled extension has a README with pictures. No restart beyond the tower's own (`tower down
tower`, then `tower up tower`), the renderer API 1.127 → 1.131 (additive, no major), no config change (every new
setting is optional). One changed call: narrate's `facts/memo` door is gone (see its entry).

- **Narrate plays a whole document** (API 1.128): **Listen** and **From here** in each section's gutter read that
  section, or it and the rest; the section playing is marked and a standing notice, **Listening · Stop**, stays up
  (#302).
  - The bus gains marks: `bus.mark(key, cap, { label })`, `bus.marks(key)` and `onMark`, held by key apart from the
    published subjects, so a document drawn again draws them. A marked section's gutter row is lit and labelled.
  - `kit.notice` is a toast that stands until its command closes it (`{ say, close }`); `/toasts.js` serves `noticer`.
    A command is lent `bus` and `notice` (`CommandKit` gains both).
  - Shelf `md` pages are drawn by sections, keyed by the shelf entry, so the gutter and everything offered on sections
    reaches them.
- **Extension guidance for agents** (API 1.129): a manifest's `guidance { brief, full }` tells a worker when and how
  to use an extension (#303).
  - `extensions.<id>.guidance { brief, full, also }` in the config replaces either text, and `also` is appended as
    "The user adds: …". A guidance with no brief is refused.
  - `tower whoami` lists one line per running extension; `tower x <id>` prints the full text. Narrate and tabline
    carry guidance.
  - `viewer/active` and `board.viewers`: a page names itself on its board stream and tells the tower when the user
    acts on it, so the board says which page was used last, overall and per renderer. Held in memory, never logged.
  - The page's `board.strip` is a new region at the top of the sidebar whose view stays mounted.
  - Narrate's memos: a worker says a short memo and the tower page used last says it aloud, waiting for a reading's
    current chunk to end. The `memos` view in the strip lists today's with Hear again and Clear.
- **Commands as icons** (API 1.130): a command's `words.icon` is a core icon by name or an SVG of the extension's own
  client folder; a name that is neither is refused when the extension loads (#304).
  - The page's `shown.tab` region holds commands inside an open shown tab, drawn as their glyph beside the tab's own
    icons. `shown.head` no longer holds commands, so every extension's command on a shown file lands in the tab, and
    those glyphs reach the keyboard through ⌘K only.
  - Narrate's Listen is a speaker icon.
- **Served modules for extension servers** (API 1.131): server code imports a served module by name, `import … from
  'tower:media.js'`, the core's own instance (#306).
  - `/media.js` and `/repos.js` are served. A name the tower doesn't serve fails at import and lists what it lends.
  - The examples load when copied outside the checkout; `files` names Shiki in its own `package.json`, so a copy runs
    `npm install` in its folder.
  - A client module that fails to bundle says its error (`500`) instead of an empty `200`.
- **Extension READMEs** (#305, #307, #308): `docs/extending.md` sets the standard for an extension's README, and `npm
  run tool:extension-shots` takes its pictures, in light and dark, from each extension's `shots.json` in a throwaway
  sandbox.
  - Every bundled extension and the files, grid and tabline examples have a README with its pictures.
  - Narrate's README is the exemplar, with two sample voice commands in `voices/`: `say.sh` (macOS `say`) and
    `elevenlabs.sh` (curl; key and voice from the environment). They are examples of the contract, not integrations.
- **Narrate's memo settings** (#310): `settings.memo.maxLength` (default 300) and `settings.memo.prefix` (default
  `{callsign} says: `, empty says none), with a `memo-settings` read that gives the limit and prefix in force.
  - **Changed call:** the `memo` verb replaces the writable `facts/memo` door. A script that wrote the door gets
    `not_found`; call the verb, which takes the calling worker's own session and refuses a text over the limit.
  - `tower extensions check` says a server that fails at import as an error (`unloadable`) with the real message.
- **Card lines on the page**: an extension's lines (the tab line) are drawn above the status line as a tinted note
  (#301).

## v1.78.0

Text after an emoji is drawn where Claude Code placed it. Run `npm install` after updating (a new dependency). No
restart beyond the tower's own (`tower down tower`, then `tower up tower`), the renderer API 1.126 → 1.127 (additive,
no major), no config change.

- **Emoji measured as Claude Code does** (API 1.127): xterm used Unicode 6 widths, where most emoji take one cell, while
  Claude measures two, so its partial redraws after an emoji landed shifted and left stray characters until a scroll
  (#299).
  - Every xterm loads `@xterm/addon-unicode-graphemes`: the page, Tower 3D's panels and desk monitors, the bridge's
    screen snapshots and the terms daemon's shells, with `allowProposedApi` set. The tower serves it at
    `/addon-unicode-graphemes.js`; `/term-view.js`'s `Xterm` takes it as an optional `UnicodeGraphemesAddon`, like
    `WebLinksAddon`. A renderer that leaves it out draws emoji-heavy TUIs misaligned.
  - The tower's restart fixes snapshots and `tower screen`. Shell snapshots follow only when the terms daemon restarts,
    which ends open shells (not Claude sessions): the user picks when. No host change.

## v1.77.0

Narrate speaks through a command the user configures, the explorer's open file lives in the address, a floor's trays
are views, and an extension can put a value on a card with a manifest alone. No restart beyond the tower's own (`tower
down tower`, then `tower up tower`), the renderer API 1.122 → 1.126 (additive, no major), no config change (narrate's
`voice` is optional).

- **Narrate's voice** (API 1.123): Listen speaks through any text-to-speech program the user configures, as
  `extensions.narrate.settings.voice.command` (an argv); with none it speaks through `speechSynthesis` as before (#294).
  - The command gets the text on stdin and prints the absolute path of an audio file (`.mp3`, `.m4a`, `.aiff`,
    `.wav`) as its last line; another exit is a failure whose stderr is the toast. It runs through `ctx.run`: no shell,
    a scrubbed environment, killed at 120 s and at halt.
  - The server serves only the audio it produced, by a token it keeps in memory; a URL never carries a path.
  - A long text is cut into chunks, the next one voiced while the current plays, from Blob URLs (WebKit refuses media
    from a server that answers no Range requests).
  - The tower serves `.mp3`, `.m4a`, `.aiff` and `.wav` by their media type, with `nosniff` like video.
  - A pause from elsewhere stays a pause, and Listen stays busy until the voice sounds.
- **The explorer's open file in the location** (API 1.124): reload, Back/Forward, a middle-click and a copied link land
  on the open file, at a followed link's heading (#295).
  - A pane gains `shows` (the key of the subject the tab shows below its own) and `args` (where in it);
    `pane.subject` keeps its meaning. `kit.showing` is optional: a view tells the renderer what it shows. `/views.js`
    gains `paneShows` and `shownOf`, `/cards.js` gains `linesAt`.
  - `#to/<n>` is gone: a link between checkout files is a real hash now. An old one in a history falls to the
    skyline.
  - Changes reads a `lines` subject by its key, so a hash naming those lines scrolls to them.
- **Trays as views** (API 1.125): `floor.trays` holds views of `collection` at row scale, so the tower page's trays name
  no extension (#297).
  - `tower/tray` draws any collection; `drafts/tray`, `policies/tray` and `reviews/tray` are their extensions' own,
    chosen by the owner rule, which now finds a collection's owner (a collection's kind is `collection.<id>`).
    `kit.location()` is optional: it lends a view where the renderer is, so a tray marks what is open.
  - Visible: the worktrees tray now sits after the collection trays, and so do the unfolded panels; trays unfolded
    before come back folded once (the state moved into each tray view); an unfolded panel sits 4px lower.
  - `display` of a collection with no view now picks its owner's (`drafts/editor` for drafts); every caller on screen
    names its view, so nothing changes there.
- **Writable facts** (API 1.126): values without code (#296).
  - A manifest fact with `writable: ["user"|"self"]` gets a door, `POST /<cap>/facts/<n>`, taking `{ session?, value }`.
    The value is checked by the fact's schema (or is `null`) and logged as the fact. A user names the session; a worker
    writes its own. HTTP, `ctx.call` and `tower x` all reach it.
  - `folds.card.project.lines: { from: "fact:<name>", pick: "last" }` puts the newest value of a string fact on the
    card as its line, with no server code; a blank value shows no line.
  - `tower x <cap> <name> [json]` reaches a writable fact's door, a verb or a read, in that order; `tower x` alone
    lists them. A name no running provider offers gets an error listing what it does.
  - `ExtensionView` gains `reads` and `facts`. The `tabline` example gives a worker's own line, with **Name tab** on
    the page.

## v1.76.0

Links in a terminal are clickable, contributed by Vinicius Borges (#287). No restart beyond the tower's own (`tower down
tower`, then `tower up tower`), then a reload of any open page; the renderer API 1.121 → 1.122 (additive, no major), no
config change. A checkout run from source needs `npm install` for the new `@xterm/addon-web-links`.

- **Terminal links** (API 1.122): in a worker's or a shell's terminal, on the tower page and in Tower 3D.
  - A web address written in the terminal, or a hyperlink a program marks (OSC 8), opens in a new tab; only http(s).
  - A file path written in it (`src/a.ts:12`, `notes/plan.md`, `report.html`) opens in the user's editor at its line,
    read from the terminal's directory through the `edit` verb; a path outside every floor is refused in a toast.
  - `mountTermView` takes xterm's `WebLinksAddon` (served at `/addon-web-links.js`) and `io.files` (`cwd`, `edit`),
    both optional: a renderer that passes neither keeps working, without links.
  - Known limits: a link wrapped onto the next line is a link on its first line only, `~/` paths and a shell's paths
    after `cd` aren't followed, and a word like `Node.js` reads as a file.

## v1.75.0

Document frames work in WebKit: links, the gutter and the nested-frame guard no longer depend on listeners WebKit
never calls. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), the renderer API
1.120 → 1.121 (additive, no major), no config change.

- **Document frames in WebKit** (API 1.121): WebKit calls no listener the page registers inside a frame that runs no
  scripts, so in Safari and Tower.app a relative link navigated the frame, the gutter stayed put and keys did nothing.
  - Links are data: while drawing a document, the view writes where each link goes. A fragment stays in the frame, a
    file of a shelf entry or a checkout goes to a page hash (`target="_top"`, still needing a click), a web link opens
    in a new tab, and a refused link loses its href and says why in its title. The shelf's markdown frames had the
    same bug.
  - `kit.href(subject or location)` gives the hash that displays a subject, the board's location when it holds one
    and `#to/<n>` otherwise. It is optional: a renderer written against 1.120 keeps the Document and shelf views, and
    the links they would place to another file draw as refused.
  - A hash naming the view in place with other args (a shelf entry's other file) now mounts it afresh; before, shelf
    links and Back between shelf files changed only the address.
  - Nested `iframe`/`frame` in a document lose `src` and `srcdoc`, `object` loses `data`, `embed` loses `src`, and
    `<base>` and `<meta http-equiv>` are removed.
  - The gutter follows the frame's scroll from the page, each animation frame while seen.
  - Known: with focus in a document, WebKit hears no chords until a click outside it; a checkout file link's
    `#to/<n>` doesn't survive a reload.
  - New `npm run tool:webkit` drives the WKWebView Tower.app runs with real clicks and keys (#290).

## v1.74.0

The page's boot race fixed, every card's Changes tally from the board, and relative links in a checkout's markdown
files. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), the renderer API 1.118 → 1.120
(additive, no major), no config change.

- **The page's boot race**: `render()` waited for nothing, so a read answering during boot (the sidebar's origins)
  could run it before the page's regions were declared and fail the page with "Cannot access 'mainRegion' before
  initialization". It now waits for the first board, which draws the page. No API change (#284).
- **The Changes tally from the board** (API 1.119): each checkout's read on the board carries `changed`, the files
  Changes counts since the work's base, and a floor's `main` sums it. Every card shows its tally without Changes being
  opened, and it equals the view's count; once the view has read, its own tally takes over as before. One definition
  of a checkout's changed files serves both the board and the Changes read. It is counted beside the board's other
  status reads, so per change and never per poll: a checkout's read about doubles when its own files change, and a
  refs-only re-read adds a few milliseconds. `/cards.js` gains `changedIn` (#286).
- **Relative links in a checkout's markdown** (API 1.120): a link to another file in a checkout's markdown file opens
  that file in the explorer, a `#fragment` scrolls to its heading, and a link out of the checkout or to a file that
  isn't there is refused with a toast. Before, it opened the tower's own `not_found` page in a tab. A relative link in
  a shown file or a kept item is refused with a toast that says where links are followed. `tabFor` now prefers a tab
  whose view `shows` the subject's kind to one merely on it, so a displayed file goes to the Files tab. The explorer's
  tree indents 8px a level behind a 16px chevron column, as VS Code does. `linkedFile` (`/cards.js`), `relativeHref`
  (`/markdown.js`) and `CheckoutFile.fragment` are additions (#288).

## v1.73.0

A file explorer for each worker, and the UI model's steps 5b, 6 and 5c: shown files, files and sections drawn by the
views by type, Changes and reviews meeting through data. Run `npm install` (shiki is new), then restart the tower
(`tower down tower`, then `tower up tower`); no host restart, the renderer API 1.113 → 1.118 (additive, no major).
**config**: one new optional line, `extensions.files.path`, turns the explorer on.

- **The file explorer** (API 1.114): `examples/extensions/files`, run in place like the other examples
  (`extensions.files.path`, the example's directory in the checkout), so `tower update` brings it. A Files tab on every
  worker, its checkout as a tree with git's marks (`M` `A` `D` `R`, `U` untracked, `C` conflict, ignored dimmed), a file
  opened read-only beside it with reveal-in-Finder and open-in-editor. Code is highlighted by Shiki with VS Code's
  grammars and themes, following the viewer's scheme; reads are confined to the checkout, capped at 1 MB for the code
  view, and nothing is edited. It is live while seen: one `git status` per repo every 2 s, slower when git is slow,
  nothing while the tab is hidden. Three core additions came with it, each additive: a read may serve a file
  (`serves: "file"`, and a read path may end in a rest param), a manifest region may carry its default layout, and the
  `file` viewer subject (#278).
- **Shown files are drawn by the views by type** (API 1.115): `tower/document`, `html`, `image`, `video`, `text` and
  `file` draw a worker's showings, so a user's view for a type can take them over. Addresses are typed: `tower/link`
  and `text/uri-list`. `tower/shown` is a `LEGACY` alias now, mapped to those views, so a layout naming it keeps
  working. Markdown, html, images, video and links look as before; the visible changes (#279):
  - text, code and JSON showings are drawn as written; a file of a type the tower draws nothing of gets the reveal and
    open-in-editor page, where its frame was blank;
  - `.htm`, `.markdown` and `.avif` are drawn as their types;
  - a markdown read failure is drawn in the tab with Read again, where a toast was;
  - the palette offers Open Text on a shown file in focus, and it survives a reload.
- **Changes ↔ reviews** (API 1.116): step 6 gives the two views a contract, each reading only its own data. A card's
  fold may add `marks` on lines, `lines` is a viewer subject that a view or command may be on, the page declares
  `lines.acts` under the picked lines, the note box is the view `reviews/composer`, and where an anchor stands is a
  read of the reviews extension (`anchors/<project>`). Viewer kinds (`file`, `lines`) are one set in the manifest
  schema: views, commands and regions may be on one, no fold. The 1.113 panel shapes stay in `/panels.js` as
  deprecated copies. What changes for a user (#280):
  - the line tip reads "click to pick this line, drag or ⇧-click for more"; a line under two notes reads "noted in n3;
    noted in n5"; the toast when a file changes under a pick reads "pick its lines again";
  - the Changes tally appears once Changes has been opened, not from opening Reviews;
  - a reviewer's Changes names its own checkout in the "settled" line.

  Known limit: with both tabs live a worker's diff is read twice, by the Changes poll and by the anchors read.
- **The explorer opens every type** (API 1.117): the views by type are on `file`, so markdown, images, html, video and
  binaries opened from the explorer are drawn as a shown file is, and a user's view for a type takes over there too.
  Text and code still go to the explorer's own view first (#281).
- **Sections and the bus** (API 1.118, step 5c): `said` and `section` are viewer subjects, held on `kit.bus`, which a
  page lends each view. A Brief's prompts and answers take commands (`said.acts`, beside the copy button), and
  `tower/document` is sectioned, a gutter beside it drawing `section.acts` level with each section; with nothing
  offered on sections a document looks as before. The narrate example (1.2) listens per section and per Brief message.
  Document frames follow links by one rule: a `#fragment` scrolls, a shelf entry's file opens in place, an allowed link
  opens a tab, anything else is refused and the toast says why. Tower 3D's logbook is unchanged (#282).

## v1.72.1

"Add to grid" works again, and the grid can take a worker in from its own bar. No restart beyond the tower's own
(`tower down tower`, then `tower up tower`), no config change, no API change (1.113).

- **"Add to grid" opens the grid.** The card head's button and the palette's action changed the URL and showed
  nothing: `displayed` offered the grid as a tab of the worker's own card, since a view that `shows` a kind was
  offered as a tab at that kind's own level. A view offered by `shows` is now a tab only for a subject below the
  level, so no view showing a kind can become a tab of that kind's own card. The grid opens on the worker's floor
  with the worker in a cell, and the tabs of a card, a showing's short form and Open Grid are unchanged (#275).
- **Grid 2.2**: Add worker on the grid's bar, while the grid has fewer than four cells. It opens a menu of the
  floor's workers on duty that are in no cell (every floor's for the board's grid), each by its lamp, callsign and
  status; the one picked takes a new cell. The bar is drawn once and updated in place, so a board update doesn't close
  an open menu, and the empty grid's note names Add worker. A user running the example in place
  (`extensions.<id>.path`) gets it with `tower update`; a user who copied it copies it again (#276).

## v1.72.0

The grid's cells as compact heads, and the rules the repository follows written down, with a rewritten README.
No restart beyond the tower's own (`tower down tower`, then `tower up tower`), the renderer API 1.112 → 1.113
(additive, no major).

- **A card's compact head and its host's controls** (API 1.113): at `cell` scale `tower/card` draws a flat two-row
  head (callsign, status, where and what extensions add, then the tabs; one row with `head: false`). The host speaks
  through the card's options (`CardOptions`, exported from `/x/tower/card.js`): `acts` are its controls at the end of
  the head, `pick` turns the callsign into a menu of other workers, and `omit` lists the commands the head leaves
  out. A press or a choice reaches the host as a bubbling `act` or `pick` event. A contributions region takes
  `{ omit }` as its options. The card at `pane` scale is unchanged (#271).
- **Live region options** (API 1.113): `RegionHandle.options(next)` and `Mounted.options?(next)` hand new options to
  what a region holds. The page's one-view and tabs regions pass them to a view that has `options`, which redraws in
  place and keeps its tab, scroll and terminal; a view without it is mounted afresh (#271).
- **Grid 2.1**: the grid's own strip is gone, and each cell is the worker's compact head over its tabs. Open and ✕ are
  the card's `acts`; the ▾ beside the callsign lists the floor's workers on duty, and picking one already in another
  cell swaps the two (both stay mounted), any other replaces this cell. Hide heads and Show heads no longer remount
  the cells: each keeps its tab and scroll. Three cells are two over one (four stay four squares). A cell whose
  worker left the board keeps its ✕. The manifest `requires` 1.113 (#272). A user running the example in place
  (`extensions.<id>.path`) gets it with `tower update`; a user who copied it copies it again.
- **`PRINCIPLES.md`**: the rules every change to the repository follows, each with its reason and the kb decision
  behind it. They take precedence over a contributor's own instructions and their agent's. `CLAUDE.md` imports it,
  then `AGENTS.md`, which is now a map and the checks; the facts only `AGENTS.md` held moved into the kb, with new
  decisions `functional-core`, `fail-clearly` and `composition-over-optionality`. The `tower:review` skill holds a
  diff against the rules a project states, and a breach is a finding that names the rule (#270).
- **README**: rewritten for a reader who hasn't installed the tower, with fresh screenshots, a small config example,
  and running an example extension in place through `extensions.<id>.path`. `tower init` points at `docs/config.md`
  for the rest of the config (#269).
- **Claude 2.1.314** is tested, the supported range raised, and the baseline is taken on it. Its check read as 2.1.312's
  did, bar an `idle_prompt` notification in one scenario that depends on when in the minute a cron fires (#274).

## v1.71.0

The UI model's step 5a, part B: the grid's cells drawn as worker views. No restart beyond the tower's own
(`tower down tower`, then `tower up tower`), the renderer API 1.111 → 1.112 (additive, no major).

- **A view is told its scale** (API 1.112): a region may declare a `scale`, and the page passes it to the views it
  mounts as `ctx.scale` (`pane` for the main pane and a worker's tabs, `cell` for a grid cell). It is optional: a
  renderer that passes none, written against 1.111, mounts views as before. `tower/card` leaves out its close at
  `cell` scale, since the close takes the whole main pane away from a grid, and keeps it everywhere else, a renderer
  that passes no scale included.
- **`card.cell`**: the region the grid example declares (`{ subject: card, holds: [views], scale: cell, arity: one }`).
  Each cell is `kit.region(el, 'card.cell', card, { 'tower/card': { head } })`: the worker's own `tower/card`, with its
  tabs (Terminal, Brief, Changes, Reviews, shown files) and its head, which the grid's toggle shows or hides. Above it
  the grid keeps a slim strip of its own: lamp, callsign, status, Open and ✕. Its manifest now `requires` 1.112 and
  needs `region` and `display`, no longer the terminal (version 2.0). A user who copied the grid example into their
  extensions folder copies it again to get this (#267).
- What the grid lost in #267:
  - The strip's mode text ("in control · 51×51") is gone: the grid no longer holds the cell's terminal handle, so the
    strip shows the worker's status.
  - A cell's open tab is the cell's own. It doesn't follow the location and isn't kept across a reload: a reloaded
    cell opens on its default, the Terminal while the worker drives, else the Brief. Which cells are open and whether
    heads show are kept.
  - Toggling heads remounts every cell, since `head` is a mount option: each comes back on its default tab, and a
    Changes tab loses its scroll, folds and pick.
  - With heads shown, each cell's head carries the worker's own verbs, `Add to grid` among them (a no-op for a worker
    already in the grid).

## v1.70.0

The UI model's step 5a: the worker view drawn by views, and a deadline on every hook answer. No restart beyond the
tower's own (`tower down tower`, then `tower up tower`), the renderer API 1.109 → 1.111 (additive, no major).

- **Hook answers have a deadline** (API 1.110): each answer to a core hook races the hook's deadline, 10 s per answer
  for `tower/spawn.gate` and 30 s for every other hook. Past it the answer is a failed one, a `hook` problem on its
  extension, so a gate that hangs no longer holds a spawn, resume or fork: the worker starts. A late answer is
  ignored. `/schema`'s hooks and the flows' hook stages carry `deadline` in seconds, and `tower flows <verb>` prints
  it (#264).
- **The worker view as views** (API 1.111): the worker's head and its tabs are core views served at `/x/tower/`:
  `tower/card` (the head, and `card.panes`, its tabs), `tower/terminal`, `tower/brief`, `tower/changes` and
  `tower/shown`, with the Reviews tab the reviews extension's `reviews/thread`. `kit.region` hosts views: a tab mounts
  the first time it is opened, then stays mounted and hidden, and `show` reaches the tab that takes a subject. A
  view's optional `tab` export answers its tab's tally from the board (`undefined` for no tab on that worker). The
  `lines` subject (`linesSubject` in `/cards.js`) lets Reviews' "show these lines" land in Changes, and an archived
  worker is a read subject. The tower page hosts them through `regions.js`, and its fallback table is gone. The last
  four workers left stay drawn, so a pane's scroll survives a switch between workers. The page remembers what it
  started, in place of guessing a new session by its age. Addresses, reload behaviour and the four pane chords are
  unchanged (#265).
- Three visible changes in #265:
  - The head's details popover no longer has a "terminal" row (the size and who types). The terminal's own mode chip
    says the same ("in control · 120×40", "watching · type to take control").
  - The Changes tally on its tab appears once Changes has been opened. Before, opening Reviews set it too.
  - Each tab reads what it needs: Changes reads the review thread for its notes' marks and Reviews reads the Changes
    against the default branch for its anchors, so while both are open the Changes are fetched twice. Reviews'
    "changed since" marks now also show when the viewer's Changes are on another scope.

## v1.69.0

The UI model's steps F2 to 4: the worker facts and the spawn gate through the dispatch, the main pane's routes and
kept items as views, and two Tower 3D key fixes. No restart beyond the tower's own (`tower down tower`, then
`tower up tower`), the renderer API 1.105 → 1.109 (additive, no major). **`npm run tower3d`** rebuilds Tower 3D.

- **`tower/fact`** (API 1.106): the verb through which a worker's own facts are logged. `tower show`, `open`, `keep`
  and `home` call it in place of posting to the host's hooks socket, so they are wrapped and listed like every other
  verb, and `tower flows fact` shows its stages. The log bytes are unchanged. `show` and `home` now need the tower up,
  as `keep` and `hire` already did (#257).
- **`tower/spawn.gate`** (API 1.107): a core hook raised on every spawn, resume and fork, answered first by the
  core's `hiring` limits, word for word, and then by extensions in fold order; the first refusal refuses, naming whose
  gate it was. An answerer that is down, throws or answers off its schema is a `hook` problem on its extension and the
  worker starts. `ctx.cards()` gives a handler every card the system holds. A floor where no running extension
  answers a core hook that has `absent` words carries them as the core's floor badge, drawn through `badgesOf`: today
  "Discards refused" and "Nothing filed" on a floor with reviews off (#258).
- **The main pane's routes as views** (API 1.108): the skyline, a floor's archive, a collection and a shelf entry are
  core views served at `/x/tower/<name>.js`, the drafts editor is the drafts extension's view and the Policies panel
  the policies extension's, and the tower page hosts them as it hosts any extension's. Addresses are unchanged
  (`shortHashOf`). Kits gain `region` and `go`, a view's `on` may name `collection.<id>`, `ctx.args` carries a
  location's args and `tower.store.on` tells a page when a view sets a key. The keymap gains `spawn` (the new-worker
  form on the floor or draft in focus), with no default chord. The palette offers "Open Policies" on a floor (#260).
- **Kept items drawn by views by type** (API 1.109): `tower/document`, `html`, `image`, `video`, `text` and `file`,
  picked by the most specific `accepts` (`coreViewOf` in `/views.js`). The interim view `tower/item` retires; the
  spec declared it interim, so this is a minor. A layout or renderer that named it names the view for the type
  instead. A video item plays, a markdown item is drawn as `documentHtml`, and "Open Text" shows the source of a
  markdown or html item. Code and configuration files (`.py`, `.ts`, `.sh`, `.toml`, `.log`…) are served as
  `text/plain`, so "new tab" on one shows its text instead of downloading it, and commands that accept `text/plain`
  reach them. Data and markup have their own types (`text/csv`, `text/yaml`, `text/xml`, `application/x-ndjson`,
  `image/avif`). An html file read is the file as written; the frame keys are added only when a browser loads it as a
  page (#261).
- **A tab left keeps its scroll**: the tower page keeps each shown file drawn, hidden when its tab is left, so a
  markdown file keeps its place, a video its time and an html page its state, in WebKit too. Past the eight shown
  last, or once closed, one is dropped (#259, by @vitoraderaldo).
- **Tower 3D claims the keys it acts on**: the movement keys while walking, so Tower.app no longer beeps on each, and
  the Escape that lets go of the mouse, so a framed Tower 3D pauses instead of the tower going home. An Escape on the
  pause card still goes home (#262).

## v1.68.0

Views in the tower page's main pane, the grid as an example of one, and autotidy, the first extension contributed from
outside. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), the renderer API 1.101 → 1.105
(additive, no major). **config**: two new optional keys, `renderers.<r>.layout` and autotidy's settings.

- **Views in the main pane** (API 1.104). An extension's manifest declares `views` (a module's `mount(host, ctx)`, the
  subjects it is `on` and `shows`, its scales, `options`, `words` and `keys`) and the `regions` inside them; the old
  reserved shapes give a problem naming the new. `/views.js` serves `viewsOf`, `layoutOf`, `hashOf`, `locationOf`,
  `pickView` and `displayed`. The page opens a view at a location written in its URL (`#v/<cap>/<view>/<subject>`),
  so a reload, a link and Back keep it, and `display` falls back to today's routes wherever no view takes the
  subject: every existing route is unchanged. A view is lent a kit (`terminal`, `run`, `display`, `toast`,
  `confirm`); commands get theirs through `runCommandWith`, while `runCommand` keeps its signature. Commands and views
  may carry default chords (`keys`), the config's `keys` overriding them and a collision refused with a problem on
  each. `renderers.<r>.layout` sets a renderer's default layout under the viewer's, served as `configLayout` by
  `GET /renderers`. Framed pages call `tower.ui('go')` and `tower.ui('display')` (#254).
- **The grid**, in `examples/extensions/grid/`: up to four of a floor's workers' terminals side by side, opened with
  ⌘⇧G or **Open Grid** on a floor; **Add to grid** on a worker puts it in. It is a view and a command, client code
  only. A grid cell's Claude terminal holds still like the worker pane's, with no scrollbar (#254, #255).
- **Autotidy** (API 1.105), contributed by Carlos Bonetti: a bundled extension, off until its settings turn a kind
  on, that tidies what a worker leaves as it goes home (its processes, its landed worktrees and absorbed branches, and
  extensions' entries such as its filed review thread) through the core's Tidy, without a press. A worktree goes only
  once its work has landed; one whose branch is pushed but unmerged stays. `docs/config.md`'s Autotidy says what
  counts as going home and the two edge cases. `card.killed` says whether the tower's kill ended a worker, and an
  extension's tidy entry may name its `checkout`. A bundled extension that is off until its settings turn it on now
  arrives at an API minor (#253).
- **`crewsOf`** in `/crews.js` (API 1.103): everyone under each worker, indexed once per floor, so the sidebar and
  `tower agents --all` walk crews in linear time (#252).

## v1.67.0

Name the tower something other than `localhost`. No restart beyond the tower's own (`tower down tower`, then
`tower up tower`), no API change. **config**: a new optional key.

- **`hosts`** lists names the tower answers to beside `127.0.0.1` and `localhost`, such as `["mini.localhost"]`.
  Every browser sends `*.localhost` to the machine itself, so two towers in one browser, one local and one through a
  tunnel, can be `http://mac.localhost:4317` and `http://mini.localhost:4318`. A POST must carry the Origin of the name
  it was sent to, so pages at other sites are refused as before. Read on every request: an edit holds at once (#248).

## v1.66.2

A fix for the Mac app. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config
change, no API change. **`npm run tower3d`** rebuilds Tower 3D, which draws its panels the same way.

- **Changes keeps its scroll in the Mac app** while the file tree is drawn. Each read that landed jumped the diffs
  back to the top in WebKit; Chrome already kept it (#246, thanks Carlos Bonetti).

## v1.66.1

Faster reads of a floor's archive and of every board. No restart beyond the tower's own (`tower down tower`, then
`tower up tower`), no config change, no API change.

- **The archive read is about 4× faster** on a floor with hundreds of archived workers. The extensions' folds redid
  floor-wide work on every archived card: the floor's collections listed again, the config read from disk, every
  review thread matched again. They now do it once per read (#244).
- **Every board is built faster:** crews and message receipts are indexed once, where each card searched every
  other (#244).
- A slow archive read logs a line of its own naming the read. It no longer reads as the board's (#244).

## v1.66.0

Extensions can address what a worker showed, renderers declare the regions they draw, and the tower stops losing file
events on macOS. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config change, the
renderer API 1.97 → 1.101 (additive, no major). **`npm ci` first** on a checkout moved by hand: a new native
dependency, `@parcel/watcher`, and the `tower` command fails until it is installed (`tower update` and
`npm run setup` already run it). **`npm run tower3d`** rebuilds Tower 3D, which changed.

- **No more lost file events.** On macOS, one recursive `fs.watch` opening or closing dropped what changed on disk
  meanwhile, for every watch of the process: a kept item or a review note could stay off the board until a later
  write. Every recursive watch now goes through `@parcel/watcher`, one stream each, and inotify with native ignores
  on Linux; a rescan the OS asks for is read as "everything stale" (#241). Not checked on Linux or WSL2.
- **`spawn` answers once the tower tracks the session.** The reply used to come before the log existed, so a read of
  the new id right after could miss. `spawn`, `cut`, `hire`, `resume` and `fork` now wait for it, normally
  milliseconds, and after 5 s answer `spawned` as before. No shape changes (#235).
- **Subjects** (API 1.98): extensions address what a worker showed (`shown:<card>/<at>`), a floor's collections
  (`collection:<project>/<c>`) and shelf entries (`shelf:<project>/<n>`), and their own kinds resolve, keyed by
  instance (`<cap>.<kind>:<instance>/<key>`, the old key kept until 2.0). Items and shown files carry `text` and
  `type`; commands take `accepts` (media types) and `on: ["item.*"]`, `runCommand` passes `target` beside `subject`,
  and a fold's actions may carry their own `words`. `parentOf` and `textOf` are new in `/cards.js`. The page draws a
  showing's badges and actions beside the worker's tabs, and the `narrate` example listens to any markdown or text
  item or shown file (#233).
- **Keys from frames** (API 1.99): ⌘K, Escape and the pane chords work with focus in a shown markdown file, a shelf
  page, a kept item or a framed renderer. The tower appends `/frame-keys.js` to the html it serves sandboxed;
  `url` frames are never heard. Tower 3D answers a key only when the building used it, so a shelf no longer also
  goes home on its Escape (#236).
- **Tower 3D lets go of the mouse when its window loses focus**, so ⌘K opens the palette over a framed Tower 3D
  with the mouse free and one Escape closes it. Other renderers that lock the pointer should do the same
  (`docs/extending.md`) (#237).
- **Flows** (API 1.100): `/schema`'s `flows` lists every core verb's stages, each open, wrapped or sealed, and
  `GET /extensions` gains `launchers`. `tower flows [verb] [--floor <project>]` shows where extensions take part in a
  verb and who does now. Spawn's `where`, `gate`, `cut` and `unplace` are listed as `planned`; nothing raises them
  yet (#238).
- **Renderers declare their regions** (API 1.101): a `renderer.json` at a renderer's root says its `regions`, `kit`,
  `keeps` and `layout`, served on each renderer by `GET /renderers` and `tower.renderer()`. A file that doesn't
  parse declares nothing and carries its `problem`; every renderer keeps serving. The page, Tower 3D and The Week
  declare what they draw today, and nothing drawn changes. `landing(drawers, extension)` in `/cards.js` and
  `tower extensions check` say where an extension's commands and contributions land, per renderer. The renderers
  table in `docs/extending.md` is generated by `npm run served:update` (#239).
- **Fixes** (#232). A git read no longer crashes the tower when a timeout's kill answers `EPERM` (macOS, a group
  whose leader exited and isn't reaped yet). An `around` link or hook answerer on a floor where its extension is off
  is passed over before its liveness is asked. `kept.js` types the policies verbs' replies as the extension's own.
  `npm test` runs in a zone where it is noon, so it no longer fails in the first hour after midnight (#240).
- **Claude 2.1.311** is tested, the supported range raised. `package.json`'s `allowScripts` names the three install
  scripts the tower relies on (`@parcel/watcher`, `esbuild`, `fsevents`), for npm's coming block (#242).

## v1.65.0

Extensions draw where their words were missing, and a worker's sandbox can't reach the real tower. No restart beyond
the tower's own (`tower down tower`, then `tower up tower`), no config change, the renderer API 1.96 → 1.97
(additive).

- **The page and Tower 3D draw what extensions add to a card and a conversation.** A card's `lines` show as quiet
  text under the card in the sidebar, in the worker header and in Tower 3D's desk head. A conversation's badges and
  actions show on its heading in the Brief (`/brief.js`'s `briefHtml` takes an `adds` callback), and its badges in
  Tower 3D's logbook (#228).
- **The quota probe's words and whose work a reviewer reviews come from their extensions' clients** (API 1.97):
  `/x/quota/quota.js` (`quotaOf`, `probeLine`, `probeTitle`, `probedLine`, `PROBE_STATE_NAME`, `PROBE_ATTENTION`) and
  `/x/reviews/reviews.js` (`reviewerOf`, `threadCheckoutOf`); `pairLineOf` and `whereLineOf` in `/cards.js` take the
  reviewed callsign. The old names stay in `/cards.js`, deprecated. `tower probes` reads its words from the new
  `quota/said` read. Every line reads as before (#227).
- **A worker's own sandbox:** `npm run sandbox -- up`, run by a tower worker, starts at `/tmp/tower-<callsign>` on a
  free port; `npm run -s sandbox -- run <command>` points `tower`, curl and `drive` at it and never at the real
  tower. `docs/extending.md` answers what three extensions built from it alone had to find in the code, with a table
  of which renderer draws which subject and contribution (#229).

## v1.64.0

The spawn form's From says where a cut really starts. No restart beyond the tower's own (`tower down tower`, then
`tower up tower`), no config change, the renderer API 1.95 → 1.96 (additive).

- **Origin's default is named only when every repo has the same one.** On a floor whose repos' default branches
  differ but share another branch, From showed that shared branch as "origin's default", and the cut started each
  repo from its own default instead. It did the same on a clone that never recorded `origin/HEAD`. From now reads
  "each repo's origin default" in both cases, and every branch the repos share is a choice of its own that cuts
  from it (#225).
- **`floor.defaultBase`** (API 1.96): origin's default branch when every directory of the floor has the same one,
  absent otherwise.

## v1.63.1

A floor whose repos have different default branches can cut a worktree. No restart beyond the tower's own
(`tower down tower`, then `tower up tower`), no config change, no renderer API change.

- **New worktree is offered whenever every directory is a git repo with an origin.** A floor whose hub and repos
  default to different branches (`main` here, `development` there) and share no other branch name lost New worktree
  and the `cut` verb, and the spawn form blamed the hub. A cut starts each repo from its own origin default, as it
  always could; the form's From says so, and a refusal now says whether the host is down or a directory is not a git
  repo with an origin (#222, by @vitoraderaldo).

## v1.63.0

Git is read when it changes, not every 5 s. While a page was open, the tower read every repo and every worktree of
every floor every 5 s, changed or not: on a floor of many worktrees the reads never stopped, and a laptop's battery
drained (#218). No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config change, no
renderer API change.

- **Reads follow changes.** Each project dir is watched; a change re-reads only what it touched (one worktree's
  status, a branch, or the repo's refs) once it settles, within a second or two and at most 10 s after the first
  change, however long a file keeps changing. Slow safety rounds catch what the OS doesn't report. On a sandbox floor
  of 6 repos and 240 worktrees, an idle tower went from about 6,800 git runs a minute to 48, and its CPU from 9.3 s a
  minute to 0.6 s. Tidy, discard and the other worktree verbs still read git afresh before they act.
- **Bare repos.** A project dir that is a bare repo is read: its worktrees and branches reach the board. Its read
  failed every time before.
- **Quieter log.** A repo whose read keeps failing the same way says so once in the tower's log, not on every read.
- **Linux and WSL2.** Watching uses Node's `fs.watch`, one FSEvents stream per tree on macOS. On Linux it costs an
  inotify watch per directory, and under WSL2 files on `/mnt/c` edited from Windows raise no events, so only the
  safety rounds see them. `@parcel/watcher` is planned behind the same seam for both.

## v1.62.0

Review threads are an extension: the last built-in to move, now the bundled `reviews` extension in the checkout's
`extensions/`. Every thread, filed thread, unseen mark, crew and reviewer reads as before, and every old name still
answers until 2.0. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config change,
the renderer API 1.92 → 1.95 (additive).

- **Reviews is an extension.** Its client and the Reviews panel are served at `/x/reviews/`; `review/append` is
  `reviews/append` and `GET /reviews/<project>` is `reviews/history/<project>`. A config's `collections.reviews` line
  now sets the collection's label and description, and `projects.<p>.capabilities.reviews.off` turns review threads
  off on a floor.
- **Resolve a note.** The Reviews tab offers Resolve on a note while the work goes on, and dims a resolved note under
  a mark naming its resolution. `tower note resolve n3 n4` does the same from a worker. A resolution is a note like
  any other: threads stay append-only and read the same in an older checkout.
- **A reviewer is known by its spawn.** `tower review` and the Review action hire through `reviews/hire`, which logs
  the reviewer's crew and its exemption from hiring limits before it starts, in place of reading its prompt. Reviewers
  hired before this release keep their crew, seat and exemption. `tower whoami` names both.
- **Tidy and discard.** Tidy files a landed thread, and a discard leaves its recovery note, through the reviews
  extension. Discard is offered where something records what it throws away (reviews, when on) and refused elsewhere,
  as before. A landed thread's row in Tidy now comes after the core's rows.
- **Archived workers** carry their extensions' parts again: an archived worker's Reviews tab is back, and a policy
  run's card shows on archived workers, both missing since the moves.
- **For extension authors.** A new core hook, `tower/discard.done`, raised after a discard removed its worktrees.
  Tidy entries take `does` and a count noun `kind: {one, many}`.

## v1.61.1

A policy's last run names its worker again when that worker has left the board, as before v1.61.0. No restart beyond
the tower's own (`tower down tower`, then `tower up tower`), no config change, the renderer API 1.91 → 1.92
(additive).

- **For extension authors.** A fold's `ctx.callsignOf(session)` names the worker of any session the tower has known,
  archived ones included.

## v1.61.0

The first built-ins are extensions: quota, drafts and policies now live in the checkout's `extensions/`, each a
bundled extension a user can turn off or replace, and `examples/extensions/` holds the first one to copy. Everything
behaves as before, every old name still answers until 2.0. **config**: `probes.quota` is now `extensions.quota`. No
restart beyond the tower's own (`tower down tower`, then `tower up tower`), the renderer API 1.87 → 1.91 (additive).

- **config: quota is an extension.** The quota probe is the bundled `quota` extension, its readings a core fact kind
  (`tower/rate-limits`) that the limits, the weekly budget and `/stats` fold whether the extension runs or not.
  `probes.quota.off` is now `extensions.quota.off` and `probes.quota.every` is `extensions.quota.settings.every`; the
  old spelling is still read until 2.0, and `tower config check` and `tower doctor` print the line to write instead.
  `tower probes [run quota]` works as before; `tower x quota read-now` reads too.
- **Drafts is an extension.** Its client is served at `/x/drafts/drafts.js`; `projects.<p>.capabilities.drafts.off`
  turns drafts off on a floor. A config's `collections.drafts` line now sets the collection's label and description.
- **Policies is an extension.** Every policy keeps its file, its approval, its runs and its slots across the update:
  nothing to approve again. The page's Policies panel is served at `/x/policies/`, and an offer is announced once, as
  the extension's ask. `tower policies` and `tower runs` print as before.
- **Example extensions.** `examples/extensions/narrate` reads a draft aloud with the browser's voice: copy the folder,
  replace `speak` with the voice you like, and add it under `extensions` in the config. Every example is loaded by the
  tests, so none goes stale.
- **Tidy and extensions.** Tidy shows and applies what an extension asks to tidy, in the page and in Tower 3D, and
  offers to archive an extension's stream months as it does the core's.
- **For renderer authors.** The moved names answer through `LEGACY` until 2.0: `probe/run`, `GET /probe/quota`,
  `board.probes`, `policy/*`, `GET /runs/<project>`, `floor.policies`, `card.run`, `board.offers`, `/drafts.js` and
  `/policies.js`, each with a deprecation header or tag naming its replacement. Count a policy's offer from
  `board.asks`, never beside `board.offers`. `wireSpawn` takes the drafts client as `io.drafts` and the palette as
  `draftsOf`; a renderer that passes neither keeps no drafts there. Pass the extensions' tidy entries
  (`addedTidyOf`) to `tidyAllAsk`.

## v1.60.0

The extension mechanism is complete: an extension can now do everything the spec gives it, short of drawing its own
views. No extension ships yet (the built-ins move one at a time next). No restart beyond the tower's own
(`tower down tower`, then `tower up tower`), no config change, the renderer API 1.81 → 1.87 (additive).

- **Verbs and reads.** An extension declares verbs and reads, the tower dispatches them by qualified name
  (`POST /<cap>/<verb>`), and `tower x <cap> <verb>` reaches them from the CLI. Every call carries its caller (the
  CLI sends the worker's session) and the chain of verbs it is a step of, so a guard sees who started it. A policy's
  run spawns through the same dispatch as everything else.
- **Stores.** An extension may own a collection, declaring the five doors others use to list, read, create, edit
  and delete it; the generic writes and `tower keep` are refused there, naming the right verb. Its streams are folded
  as they grow, and it logs facts on sessions.
- **Folds and contributions.** An extension adds its part to cards, floors, items and the board, actions and badges to
  any subject (`board.adds`), and asks for the user beside the waits (`board.asks`). Commands run in the browser from
  its own files, served at `/x/<cap>/`. The page, the ⌘K palette and Tower 3D draw them through `/cards.js`.
- **Middleware and hooks.** An extension wraps verbs and hooks (`around`), raises hooks of its own and answers the
  core's: discard asks before removing, Tidy hands each extension its own entries. Tidy and discard act through the
  core's verbs, so a guard sees every step.
- **Slots, triggers and checks.** The policies' loop is the core's slot loop, `every` beside crons: policies behave as
  before. Extensions fire on time and on board changes, declare checks `tower doctor` runs, and run processes with the
  environment scrubbed. `tower extensions restart <id>` loads an extension's whole folder fresh; `tower extensions
  check <dir>` and `freeze <dir>` (`contract.json`) are the author's loop.
- **Launch.** An extension adds fields to the new-worker form, logged as facts before the worker starts, and
  contributes instructions, a first prompt's tail, env, default model and effort, flags and a plugin to the workers it
  launches; two contributors on one flag or env key, or one on a key the config sets, refuse the launch, naming both.
  Contributed env is logged with the session's argv: it is no place for secrets. Crews and the hiring limits read the
  new `tower.reports-to` and `tower.exempt` facts, and an exemption is drawn on the card it lifted a limit for.

## v1.59.0

The tower finds, resolves, starts and shows extensions: the first of the extension mechanism's lanes, with no
extension using it yet. No restart beyond the tower's own (`tower down tower`, then `tower up tower`), no config change
(three new optional keys), the renderer API 1.80 → 1.81 (additive).

- **Extensions, loaded and seen.** An extension is a folder holding an `extension.json` and, optionally, a server
  module: bundled ones in the checkout's `extensions/` (none yet), the user's named by the config's `extensions`. Each
  manifest is strict (an unknown key refuses it, at its path) and resolved before any code runs: invalid, too new or
  too old, unmet, in a cycle or in conflict, it is refused and its dependents skipped, each with a reason. The rest
  start as resources of the tower's system and restart on their own when a config edit changes them.
- **Config:** `extensions` (by id: `path`, `off`, `settings`), and per floor `projects.<p>.extensions.<id>.settings`
  and `projects.<p>.capabilities.<cap>.off`. `tower config check` reads each extension's settings against its
  manifest. `docs/config.md` has them.
- `board.extensions`, `GET /extensions` (the registry and the topology), `tower extensions` and `tower doctor` say
  what each extension is doing and why; the tower page draws them beside the probes. `/schema` serves the manifest's
  JSON Schema as `extension`, every key marked with the version it arrived in.
- braided 0.3.2: the topology's Mermaid and DOT quote every resource id.

## v1.58.0

The host logs what extensions will need, and the tower process becomes a system of resources. It asks a **host
restart** (protocol 3): `tower down`, then `tower up`, which ends every session and shell; all can be resumed. No
config change, the renderer API 1.79 → 1.80 (additive). Until the host restarts, a newer tower shows the host as
outdated; spawns and resumes still work.

- **host restart** Each session's header names its `runtime` (`claude`; a header without it is Claude's). A spawn may
  carry `tower.*` facts, logged right after the header and before the session's first event; nothing sends them yet,
  and the tower refuses a spawn with facts while the host is older. A worker ended by a signal it didn't catch, as by
  `kill -9` or a crash, is now stranded (resume, carry on or let go), where before it read as an ordinary end.
- The tower process is a system of resources (braided 0.3.1), started in dependency order and halted cleanly on
  `tower down`; a resource that fails to start fails the boot clearly.
- `GET /extensions` answers the extensions the tower runs (none yet) and the topology of its resources, Mermaid
  included; `/schema` lists it. Nothing else changes for a renderer.

## v1.57.0

The new-worker form names Claude's real defaults, and the shared modules split by concern. No host restart, no
config change, the renderer API at 1.79 (additive). Restart the tower (`tower down tower && tower up tower`), then
reload the page; rebuild Tower 3D (`npm run tower3d`) if you use it.

- The new-worker form shows the model and effort Claude would start on, as `opus 5.5 (default)` and `medium
  (default)`, where it said only "Claude's default". The tower reads them from what workers actually ran on: the latest
  turn of a worker launched without a model, and that model's latest effort (Claude keeps effort per model). A
  `/model` pick, which Claude saves for every new session, shows from that session's next turn. One value for the
  machine: a project whose own `.claude/settings.json` pins a model still shows the machine's. Before any worker has
  run, the form reads as before. On the board as `claudeDefaults`.
- `keepingViewedFileTop` (`/panels.js`): the Viewed box's scroll, its own function. `keepingFileTop`'s `viewed`
  argument still works.
- `cards.ts` and `panels.ts` are split into a module per concern; `/cards.js` and `/panels.js` serve exactly what
  they did.

## v1.56.1

Changes with the file tree. No host restart, no config change, the renderer API unchanged at 1.77. Reload the page;
rebuild Tower 3D (`npm run tower3d`) if you use it.

- With the file tree open beside the diffs, ticking a file's Viewed box now always scrolls that file to the top, the
  next file right after it. It only did when the reader was inside the file's diff, so a header partway down the
  screen folded in place and left the reader to find the next file. Without the tree, and for the fold caret, nothing
  changes. Thanks to Carlos Bonetti (#185).

## v1.56.0

Groundwork for extensions, and a reap that stays in its own root. No host restart, no config change, the renderer API
at 1.77 (additive). Restart the tower (`tower down tower && tower up tower`), then reload the page.

- `tower reap` with no id ends only what this system root's sessions left running. It took every process on the
  machine carrying a session id, so run against a sandbox (`TOWER_CONFIG` elsewhere) it ended every real session on
  every floor. `tower reap <id>` now refuses an id that isn't one of the root's sessions, as `screen` and `attach` do.
- `GET /schema` lists every GET route under `reads`, derived from the server's own route table: each with its `path`
  (named params, `/screen/{id}`), its `kind` (`json`, `stream`, `page` or `schema`) and its `query` as JSON Schema
  when it takes one. A client that read `reads[name].query` for every entry should check for it: `query` is present
  only when the read takes one. The streams are described on their routes too.
- The `tower` command's verbs are one table both its dispatchers read: usage, help and dispatch derive from it, and
  every verb behaves and prints as before.
- The attention machine (`/attend.js`) runs on `loop`'s `Handlers` like the other shared machines: what the viewer's
  window shows (`focus`, `visible`) and which worker their view is on (`watch`) are events, kept in its state.
  `attendHandlers` and the new events are additions; the old step functions remain as wrappers.
- Terminal: hovering a second tab's terminal and then clicking it no longer flickers. The first window's focus-out
  report took the PTY back as if typed; focus reports now pass to the PTY without taking it.

## v1.55.1

The palette in WebKit. No host restart, no config change, the renderer API unchanged at 1.76. Reload the page.

- In `tower app` and Safari, ⌘K opened the palette empty: the input and the footer with nothing between them. Its
  list now keeps its rows' height in WebKit as it does in Chrome, and still scrolls under the palette's height
  (thanks, Carlos Bonetti).

## v1.55.0

The palette after a first night of use, and keys macOS leaves alone. No host restart, no config change, the renderer
API unchanged at 1.76. Restart the tower (`tower down tower && tower up tower`): the keymap's defaults ride the
board. Then reload the page.

- The panes' default chords are now ⌃⇧1–⌃⇧4 (terminal, Brief, Changes, Reviews). macOS takes ⌃1, ⌃2… for "Switch
  to Desktop N", one per desktop, so they never reached the page. A config that sets `keys` for them keeps its own.
- `shell-here` hides the shell dock from any shell, not only the selected worker's: open the worker's shell, open
  another, and the same chord still takes you back to the worker.
- The palette on an empty query lists everything it can reach, to scroll through before you know what to type: the
  selected worker's actions, who waits on you and recent picks on top, then every worker (yours first), command,
  floor action, floor, shelf entry and draft in groups, with the capabilities and the patterns last. Group headings
  stick as the list scrolls. A worker's earlier conversations and leftover processes are a group of their own.
  The footer's hint stays one line.
- The tower page reserves its scrollbars' space (`scrollbar-gutter: stable`), so a scrollbar appearing doesn't shift
  the sidebar, the panels, the sheets or the palette sideways.

## v1.54.0

The command palette, and the foundations extensions will build on. No host restart, no config change, the renderer
API 1.75 → 1.76 (additive). Restart the tower (`tower down tower && tower up tower`) and reload the page. A checkout
that serves Tower 3D rebuilds it (`npm run tower3d`).

- The command palette (⌘K): go to any worker, floor, shelf entry or draft, or do what the selected worker and its
  floor offer, by typing. An empty query shows the selected worker's actions, who waits on you and your recent picks;
  a query ranks by how well it matches (a better match always wins), then by the selected worker and its floor.
  Entries show their chords, so the palette teaches the keys it replaces. Nothing in it is a form: a pick runs, or
  opens the dialog its button opens, and asks the same confirm. Capabilities that name a command are its hint; the
  rest show only when a query matches them. "Patterns users are discovering" opens a sheet of the patterns. Entries
  and ranking are pure and served at `/palette.js`, so any renderer can draw the same palette.
- Verb words: every verb the board offers has a label, a hint and the API verb it calls, keyed `<subject>/<verb>`
  (`card/send-home`, `worktree/recut`), served at `/verb-words.js`. The tower page's buttons read their labels from it.
  Keymap commands gain a short `label`.
- `shell-here` toggles: from the worker's shell it hides the shell again and goes back to the worker's terminal; with
  several shells in that directory it focuses the one the dock shows.
- Every GET the tower serves is an entry of one table, each naming its API read or its kind (page, stream, schema),
  checked against the API's declared reads by the typecheck. A query string on `/archive`, `/conversations`,
  `/reviews`, `/screen` and `/shell` no longer answers 404.
- `board()` and `allCards` take one `SystemView` record, the snapshot of the system the board is derived from.
- `npm run test:page-boot` boots the tower page over a tower alone in headless Chrome, clean of page errors, in CI
  beside Tower 3D's boot.

## v1.53.0

What the tower can do, shown where you look. No host restart, no config change, the renderer API 1.72 → 1.75
(additive). Restart the tower (`tower down tower && tower up tower`) and reload the page. A checkout that serves
Tower 3D rebuilds it (`npm run tower3d`).

- Tips: the tower page shows one tip at a time at the right of the shells strip, hidden when the strip has no room.
  A tip is a capability (a line on something the tower lets you do; one naming a command shows its chord and runs it
  on a click) or a pattern (a short story of what users found doing with the tower, the story on hover). A × dismisses
  a tip for good; Settings turn tips off or bring the dismissed back. Capabilities are data in `/capabilities.js`,
  patterns are markdown files in `docs/patterns/`, read at `GET /patterns`: add yours by pull request (API 1.75).
- `shell-here` (⌃\`): a shell in the selected worker's directory, the one already open there or a new one, and from
  that shell back to the worker. Every button a command runs names its chords on hover, and a plain chord is named
  with where it fires (`Esc outside a terminal or a text field`); `/keymap.js` exports `keysHint` (API 1.73).
- Setup ends with what to do next and opens the tower in the browser (`--no-open` leaves it closed). Until a first
  worker runs, the skyline welcomes you: what a floor and a worker are, a button to start one on each floor, and the
  tour to ask it for.
- The shortcuts, landing and send-to-a-worker sheets close from a × beside their title and from a click on the
  backdrop; selecting text past a sheet's edge keeps it open.
- Policies and their offers carry `actions` beside their `calls`, and the core reads offers only from `actions`:
  `can()` checks them (API 1.74).
- Claude Code 2.1.306 tested.

## v1.52.1

A patch release. No host restart, no config change, the renderer API unchanged at 1.72. Reload the page; a checkout
that serves Tower 3D rebuilds it (`npm run tower3d`) for the prefab editor's dialog.

- The tower page asks before its destructive verbs (Tidy and Tidy all, send home, let go, resume all, discard, the
  worktree verbs, kill shell, reap, deleting a kept item) in a dialog of its own, drawn from the design's tokens: the
  question, then what it means, and a button named for the verb. Cancel, Escape and the backdrop answer no, a long
  ask scrolls inside the dialog, and no shortcut runs while it is open. The prefab editor asks and names new states
  the same way; cancelling a name adds nothing (#156, by @CarlosBonetti).

## v1.52.0

The Changes panel's file tree. No host restart, no config change, the renderer API 1.71 → 1.72 (additive). Restart
the tower (`tower down tower && tower up tower`) and reload the page. A checkout that serves Tower 3D rebuilds it
(`npm run tower3d`).

- The Changes panel can show the changed files as a tree beside the diffs, off until you turn it on in Settings
  (Changes: Tree) or with the Files button in the panel's head. Folders come first, a folder holding a lone folder is
  joined to it (`src/app/routes/`), and each repo gets its own root while a worker spans more than one, with its name
  on each file's header too. Folders and roots fold; a file in the tree scrolls to its diff and is checked once
  viewed. The tree sticks below the panel's head, scrolls on its own and keeps its place as files are marked viewed.
  The choice is the viewer's `changesTree`, so the tower page and Tower 3D's desk show it alike (#153, by
  @fliptaboada).
- The viewer's record reads a value kept in `tower.store` that is not of its field's kind as the field's default (#154).

## v1.51.0

Wave D of the consolidation pass, its last. No host restart, no config change, the renderer API 1.70 → 1.71
(additive). Restart the tower (`tower down tower && tower up tower`) and reload the page. A checkout that serves
Tower 3D rebuilds it (`npm run tower3d`).

- Every terminal holds the PTY's one size the same way, through one shared machine served as `/term-view.js`: the
  page's worker terminal, the page's shell and Tower 3D's desk. A new terminal takes the size when no other views it,
  typing takes it back, and a resize from another viewer hands it over while the view follows at a font that fits.
  Shells follow this rule now: the page's shell took the size on every pane resize and never followed another
  viewer, so two viewers fought over it. Its pane says how it holds the shell, as the worker's terminal does.
  Tower 3D's desk no longer takes the size back when its panel resizes after another viewer took it. A view keeps
  control when the echo of its own earlier resize arrives late (#150).
- Ticking durations (the worker's pill, the sidebar's ages, the panels' "read … ago") are marked `translate="no"`:
  a page translator rewrote `4m 23s` into words each second, flickering the pill. The pill keeps its width as its
  digits tick (#149).

## v1.50.1

A patch release. No host restart, no config change, the renderer API unchanged at 1.70. Workers spawned from now on
read Claude Code 2.1.304 as tested; restart the tower (`tower down tower && tower up tower`) to drop the "untested"
flag from the board.

- Claude Code 2.1.304 is tested. Its check read the same as 2.1.303's: a subagent's failed tool call carries
  `agent_id` and `agent_type`, as earlier releases' do, now in the baseline (#147).

## v1.50.0

A small release. No host restart, no config change, the renderer API unchanged at 1.70. Restart the tower
(`tower down tower && tower up tower`) and reload the page. A checkout that serves Tower 3D rebuilds it
(`npm run tower3d`).

- The settings and limits popovers, and the new-shell picker, are sized to their content in `tower app` and Safari.
  WebKit stretched them to the window's height, spreading the limits' rows apart (#144, by @CarlosBonetti).
- A worker killed by a signal from outside the tower (a stray `pkill`, say) is stranded, not ended: it stays on duty,
  "resume all stranded" brings it back, and it carries on when it was mid-turn. A worker the tower killed or sent home
  still ends.
- The worker brief says a path named in an answer is not shown to you, and to stop a process by its PID, since a
  pattern kill matches other workers' command lines. Workers spawned or resumed from now on get it.
- Tower 3D's desks carry the forge's real-size props (mugs, plate, bowl, slice, pen cup and plant), vendored in
  `renderers/tower3d/forge` and measured as one more pack of the kit (decision `forge-kit`), drawn at ×1.25 for now.

## v1.49.0

The third wave of the consolidation pass: the tower page split into a module per pane, and what each renderer has open
held as machine state, fed only by events. No host restart, no config change. The renderer API moved 1.66 → 1.70,
additions only but for two removals made as minors by exception (below). Restart the tower
(`tower down tower && tower up tower`) and reload the page. A checkout that serves Tower 3D rebuilds it
(`npm run tower3d`).

- Escape now leaves every view of the page's main pane: policies, a collection and an item included. The stats open on
  the floor in view from every view, and the ask banner no longer shows over a collection or an item. Behind it, what
  the main pane shows is one value (`MainView`, `renderers/page/view.js`), named by the URL hash and read back from it,
  and every way into a view goes through one `go`.
- Reloading on a worker keeps the pane you picked: the hash names it (`#<id>/changes`, `#<id>/reviews`, a shown page),
  and a plain `#<id>` still opens the default. A pane the worker no longer has falls back to the default.
- The watched worker, whose waits stay quiet, is the one on screen while the window is focused and visible, on the page
  and in Tower 3D alike (`watching`, `/attend.js`). Focus moving into a page framed in the tower keeps it watched.
  Tower 3D's open desk is now its machine's state, so a desk's waits ring while Tower 3D's window is in the background,
  as on the page.
- Tower 3D opened or reloaded behind another tab rings for waits: before, every board reached its attention only once
  the tab was shown, and the first one it saw was the silent first board. A browser may still mute sound in a
  background tab; the notification shows.
- The tower page is `page.js` composing a module per pane (sidebar, worker, review, screen, shells, stats, settings,
  shelf, archive, draft, kept, dialogs and others), 2,777 lines down to 709. The board, its error, the viewer's record,
  N's round and a draft's autosave are the page's machine's state, each changed by its own event; the sidebar's stats
  are a machine of their own over held reads.
- **Removed, as minors by exception:** `/attend.js`'s `attendHandlers` and `AttendCtx` (released in 1.66), and the
  `ctx` argument of `/loop.js`'s handlers and `loop` (released in 1.61). Both shipped in v1.48.0 the same day and no
  renderer outside this repository used them. Run attention's steps with `attendStep(a, event, watched)` in your own
  machine, with `watching` and `eyeStep`; handlers take `(state, event)`. The world enters a machine only as events
  (decision `machines`).
- New shared exports (API 1.68, 1.70): `attendStep`, `watching`, `eyeStep`; `when`, `shownKey`, `shownHref` and
  `sentHome` in `/cards.js`; `AUTOSAVE_MS` and `DRAFT_STATE`; `MOVE_COMMAND`; the settings popover's `section` and
  `choice`. The page and Tower 3D read each from shared where each kept a copy. Tower 3D's send-home now says it as the
  page does: the worker first, then its crew.
- `policy/run` takes `start` and `slot` paired (API 1.67): a run by hand takes no slot, any other start requires one. A
  call that was already invalid is refused at the input, in the schema's words.
- `esc` is one function escaping all five characters, used by The Week and Tower 3D's tools. `tower ls` says a
  worker's time as every renderer does (`1h 12m`), and `tower kept` says sizes in decimal units, as the page does.

## v1.48.0

The second wave of the consolidation pass: the logic the tower page and Tower 3D each wrote by hand, now run from shared
machines, which fixed the places where the two had drifted. No host restart, no config change, the renderer API moved
1.61 → 1.66 with additions only, which ask nothing. Restart the tower (`tower down tower && tower up tower`) and reload
the page. A checkout that serves Tower 3D rebuilds it (`npm run tower3d`).

- Tower 3D now rings for a policy's offer that opens, as the tower page always did, and stops reminding you of waits
  while the tower is lost, as the page did. It counts the tower as answering again only when a live board lands, not
  when its plan re-runs the board it held. The attention machine (`/attend.js`) says what a viewer is told about waits
  and offers once for both: what begins is said, notified and rung but for the watched worker's, a reminder is a timer
  that never rings while the tower is lost, and a dismissal is kept in the viewer's record and its notification closed.
  On the page, a wait you looked away from is reminded on the next 30 s beat.
- The new-worker dialog: a second Esc while Start waits no longer closes it and leaves your prompt kept as a draft
  beside the worker started on it. A start that fails opens the dialog again on its error, as it was asked to open. The
  dialog is one machine (`/spawn.js`: closed, editing, starting; `wireSpawn` runs it), where each renderer kept its
  floor, its draft and "starting" in a data attribute, a variable and a styling attribute. Tower 3D unlocks the pointer
  as it shows, also when a failed start opens it again.
- A press the board stopped offering now says so. Resume pressed after the worker was resumed elsewhere did nothing; it
  now toasts that the worker no longer offers it, the same sentence for send home, a discard whose worktree moved, a
  resume of the stranded and a spawn. Behind it, a card, conversation, resource, floor, worktree, branch, thread and
  probe carry `actions`, each offered verb paired with its call (API 1.64); `verbs` and `calls` stay on the board,
  derived from it so the two can no longer disagree. Both renderers, the CLI and the server take a call through
  `callOf`, and `offeredCall` fails with the sentence the toast shows. The server logs a leaver
  whose card offers no send-home. Removing `verbs` and `calls` is a later major.
- The viewer's settings are one record (`/viewer.js`, API 1.63): dismissals, the ring, the brief rendered or raw, the
  diff layout, unfolded crews and the Stats range, read whole on every board and when a framed page writes to the
  store. The keys are unchanged, so what you set reads back. A rendered-or-raw choice or diff layout made in one
  renderer now reaches the other on its next board, a shown brief redrawing as it changes, instead of after a reload.
  Tower 3D now keeps the Stats range as the page does, and the two follow each other.
- Changes and review threads are read by the same held reads in both renderers (`/reads.js`, run by `/panels.js`): the
  last read stays drawn until the next lands, a read overtaken by a later one lands on nothing, and a failure shows only
  while nothing is held. Fixed: the tower page's Changes poll kept reading after leaving for a shelf page or a draft,
  until another worker was selected; a review thread whose new version failed to read was fetched and toasted on every
  draw, and now only when asked (Read again, the poll, a new version); a Changes read that failed under another scope
  showed "loading", and now shows Read again. In Tower 3D a desk's Changes are read again when its worker's turn ends,
  and its poll stops as the desk closes or leaves Changes and Reviews. The page keeps the compared scope for each
  worker, as Tower 3D did.
- The `machines` convention (decision, and a line in AGENTS.md): state with more than two states, anything timed or
  anything two renderers need is a machine of pure steps, one handler per event, run by the shared loop (`/loop.js`,
  API 1.62), where a timer is an effect carrying the event it fires and a renderer's executors do the I/O. A machine
  any renderer needs lives in `src/shared`, served. The five served modules this release adds (`/loop.js`, `/reads.js`,
  `/viewer.js`, `/spawn.js`, `/attend.js`) are additions, and `ringing` stays exported from `/cards.js`.

## v1.47.0

The first wave of a consolidation pass (the bridge's types made honest), hiring across floors, and Tower 3D's larger
meeting rooms. No host restart, no config change, the renderer API moved 1.60 → 1.61 with additions only, which ask
nothing. Restart the tower (`tower down tower && tower up tower`) and reload the page. A checkout that serves Tower 3D
rebuilds it (`npm run tower3d`).

- `tower hire … floor <id>` starts a worker on another floor, refused with the floors listed when none has that id. The
  new floor's defaults cut the worker, and its hiring limits decide, counting the hirer's depth and live hires on every
  floor. A hire on another floor heads its crew on its own floor with "hired by X (floor)", and is linked under its
  hirer in `tower agents`, in `tower agent`, in `tower home` and in the tower page's crew, where clicking the row opens
  the hire's card on its floor. A card's `hiredBy` names the hirer's floor (API 1.60).
- Consolidation, first wave: the bridge's types say what the data is. A session's state is a union (a blocked one
  carries its screen and nothing else, a compaction's trigger is read once), and a worker's lifecycle (live, stranded,
  cut off, waiting, stuck, on duty, leaving) is derived in one place, `lifeOf`, read by the board and by Tower 3D's
  fixture boards. The fixtures had drifted from the board: a reviewer the user started now reports to its author, a hire
  names its hirer, and one board no longer keeps a worker blocked after it turned to working. The board's fields are
  unchanged, and the frames are identical.
- A policy's view is valid or invalid, a run is by hand or at a slot, a check exited or errored: unions in place of
  optional fields and casts, the JSON on the wire the same and the board's schema now saying it as `anyOf`. The API
  adds `standingOf`, `checkFound` and `ValidPolicyView` to the served modules (1.61).
- The Week waits for its first board: its steps start disabled and attach once the board and the archives land, a link
  to a week read by the first draw.
- Tower 3D's meeting rooms are deeper and Meeting · 4 wider, their tables centred with room to walk round and a fourth
  laptop seat on the counter. `tower3d.ready()` rejects when the start fails, a file that would not load among the
  causes and named in the error, so the CI boot check fails in seconds instead of at its timeout.
- Claude Code 2.1.303 is tested, and `tool:claude-check` sees a turn that starts in the same read as the session
  (a prompt given at spawn) instead of waiting out interrupts.
- `fork` fetches origin first, as every worktree verb does, so a review's base and the unpushed commits it snapshots are
  read as origin has them now.
- The kb is re-reviewed across most entities, and says other local accounts are the machine's to guard.

## v1.46.0

Hardening: one way to start a worker, a stricter API, the client JavaScript and the tower page's script under the
typecheck, and the tower's API and Tower 3D tested in CI. No host restart, no config change, the renderer API
unchanged. Restart the tower (`tower down tower && tower up tower`) and reload the page. Restart the terms daemon
(`tower down terms && tower up terms`, which ends open shells) when convenient: until then an unknown shell still
answers `refused`.

- `tower spawn` and `tower resume` go through the tower's `/spawn` and `/resume`, so the CLI follows the tower's
  rules (a lost worktree refused, a typed callsign checked against the workers on duty), and fail clearly when no
  tower runs. `spawn`'s usage names `--callsign`.
- The API reads a command's body up to 8 MiB and refuses one past it as `invalid`. `/shown/<id>/` and
  `/r/<name>/` serve nothing hidden below a shown page's folder or a renderer's root (`.git`, `.env`, `.ssh`). Every
  GET is read-only, as the decision `agents-have-every-capability` now says.
- `tower.js`, The Week's `week.js`, the mod's `register.js` and the tower page's script, now its own `page.js`
  beside `index.html`, are checked by `npm run typecheck` through JSDoc. The check found a worktrees tray that
  threw on a floor with an edited kept branch, fixed.
- Claude Code 2.1.302 is tested. `tool:claude-check` takes `--retries` (default 1), keeps its scenario folders
  across runs so Claude's trust list stops growing, and answers `due`, exit 0 when the installed release is
  untested: a policy's `check` line, so a floor can be offered a check run on each new release (runbook
  `new-claude-release`).
- An unknown shell answers `not_found`. A manual `/compact` while a worker watches a subagent leaves it `watching`.
  Tidy archives a floor's closed project-stream months. `tower config check` flags unknown keys at any depth. `tower
  runs --limit` stops at 20. A bare `*` minute in a policy's cron says why it is refused.
- The kb skill's `kb.mjs diagrams` parses every diagram its page draws with the mermaid the page loads, in headless
  Chrome; two broken flow diagrams are fixed.
- CI runs one integration test of the tower's API and boots Tower 3D (`npm run test:tower3d-boot`), and reads the
  kb's suspects against a pull request's base without racing it.

## v1.45.0

Tower 3D gets a break room, and reviewers carry their chairs. No host restart, no config change, the renderer API
unchanged. A checkout that serves Tower 3D rebuilds it (`npm run tower3d`).

- A hire whose answer has waited on its hirer for two minutes takes a break in its floor's game room: it plays at a
  free cabinet, else stands among the onlookers, and walks back to its desk or meeting seat when prompted. Its desk
  reads AWAY, and a meeting holds its seat as an empty chair, so the table shows who is working and the game room who
  waits on the coordinator. Leads and reviewers stay put. The game room's standing places are slots, placed by hand.
- A reviewer rolls its chair in beside its author and out ahead of it into the elevator, sits turned as the desk
  dressing's reviewer slot is, and walks its author's aisle however that slot is turned.
- The prefab editor survives a model the vendored kit lacks: the build names the model, the prefab placing it and the
  `vendor` command, the editor draws the error over the last build and stays up, and a bad scene path answers 404.

## v1.44.0

A review loop closes at whoever hired the author, and Tower 3D's meeting rooms are lighter and solid. No host restart,
no config change. The renderer API moves to 1.59, additions only. Restart the tower (`tower down tower && tower up
tower`), rebuild Tower 3D (`npm run tower3d`) and reload both. Workers started after the update read the new skills.

- A hired worker reports to its hirer once it has answered a review's notes, and its reviewer tells the hirer the
  verdict, so a coordinator hears the loop close without you relaying it. Send, from a worker (`tower send`), the
  tower page or Tower 3D, tells a hired worker whom to report to (`sendText` takes the hirer).
- Tower 3D draws a level's empty meeting chairs as two instanced meshes, up to ~180 fewer draw calls facing a room,
  and you no longer walk through meeting chairs, taken or empty.
- The meeting tables, rooms and lounge are placed by hand: seats spread so workers stop brushing elbows, the eighth
  seat at the table's foot, counter chairs tucked in. October's candy and the working pencils clear the monitor.

## v1.43.1

Tower 3D stays smooth near workers. No host restart, no config change, the renderer API unchanged. A checkout that
serves Tower 3D rebuilds it (`npm run tower3d`).

- Aiming tests a worker's shape exactly only when the crosshair's ray enters the box round its posed bones. Near a
  crowd, a crew's meeting room or a row of desks, the frame's CPU time drops from 10–24 ms to 3–7 ms, and what you aim
  at is the same as before.

## v1.43.0

Tower 3D's desks turn, and crews meet. No host restart, no config change, the renderer API unchanged. A checkout that
serves Tower 3D rebuilds it (`npm run tower3d`).

- Desks face +x, away from the control room, so from its console you read screens over the workers' shoulders.
  Workers walk the aisles between the columns to and from their chairs, sit, stand and pull the chair out along the
  desk's turn; reviewers, rugs and colliders follow it.
- A crew of three or more on duty, lead included, gathers in a meeting room and walks back to its desks when its lead
  goes home. The first crew takes Meeting · 8, the next Meeting · 4. The lead sits at the head of a long table that
  grows with the crew, members past its seats sit at the room's counter, then stand. A member sent home leaves the room,
  and a resumed worker comes back as a new arrival.
- Each seat in a meeting has a laptop showing its worker's live terminal, and sitting there drives the worker.
- A desk whose worker is in a meeting reads AWAY and says where it went; E there takes you to it.

## v1.42.0

Tower 3D's floor gets a plan: a loft over the control room, and rooms placed from anchors. No host restart, no config
change, the renderer API unchanged. A checkout that serves Tower 3D rebuilds it (`npm run tower3d`). The desks are not
yet turned and the meeting rooms have no tables: later releases.

- A floor is a 6.6 m storey, up from 4.2: three floors stand 25.3 m to the roof. The elevator's car keeps its speed, so
  a floor takes a little longer to ride.
- Every floor has a loft deck over the left wing's back, with a straight stair you walk up and glass rails on its open
  edges. The walker stands on the stair's treads and on the deck, and what you see and bump into depends on which you
  are on.
- The control room stands on the deck, entered from the terrace, and its inner wall is glass toward the desks: from the
  console you see the floor. Its video wall is a two-sided band in that glass, one face into the room and one out over
  the desks, each read left to right from its side. Picks and sight pass the glass and stop at the band, and the door
  finds the tile on the face turned toward you.
- A floor's rooms are prefabs placed from its anchors, on a plate sized for three rows and a meeting strip: the archive,
  holding the shelf, and the game room, holding the arcade, under the deck; the lounge; two meeting rooms, for eight and
  for four, along the front glass, still empty; and the hero between them. A game room with no games hangs a sign saying
  how to fill it, which comes down with the first game kept.
- Every shelf entry and every shell is drawn: the pieces keep full size while they fit (seven shelf entries, four
  shells), then shrink together to fit. The Running board reads whole at its nook's width.
- The kit carries a prefab's boxes, drawn and walked round (glass writes no depth and casts no shadow), and the prefab
  editor resizes them along each axis, by the gizmo or by numbers.
- Boxes that shared a face no longer flicker: the rooms' walls, jambs, glazing and panes each belong to one box, and
  what meets the building's glass, the deck's slab and the control room's shell included, runs 2 cm past it.
- Closing anything that took the camera (a tile, a desk screen, a kiosk shell, a game, the overview) while you stand on
  the deck no longer flies the camera 3.3 m low into the archive before it snaps back.

## v1.41.2

The desk's remaining fixed places are placed by hand. No host restart, no config change, the renderer API unchanged. A
checkout that serves Tower 3D rebuilds it (`npm run tower3d`).

- A scene's states can fall in `groups` that exclude each other, and a desk takes one state from each: its status, the
  pile its context has grown, and the season. The prefab editor picks a state per group.
- The second monitor, the cat's perch, the trophies, a reviewer's seat and the visitors are slots of `desk_dress.json`,
  and the context pile and October's candy are its states, placed in the editor; per-worker jitter is gone from them.
- A desk's slots are read in its states, so a place moved in one state shows in the office as in the editor.
- A reviewer going home stands up out of its chair and takes the chair along.

## v1.41.1

The desk's props placed by hand, and a gizmo you can use from where you sit. No host restart, no config change, the
renderer API unchanged. A checkout that serves Tower 3D rebuilds it (`npm run tower3d`).

- The desk dressing's props are placed by hand in the prefab editor, clear of the monitor: the desk's own cactus and
  mug, the watching mug, the done pizza, and the logbook and papers per state.
- The prefab editor's and the dresser's two-axis handles stand on the side of the object you look from: a desk seen
  from the worker's seat no longer hides them behind its monitor.

## v1.41.0

Tower 3D loads its models as files, and the prefab editor shows the real desk. No host restart, the renderer API
unchanged. A checkout that serves Tower 3D rebuilds it (`npm run tower3d`).

- **config**, only if your shelf frames one of Tower 3D's built pages as an `html` entry (such as
  `renderers/tower3d/out/lab.html`): it can no longer load its models, because an `html` shelf page fetches nothing
  beside it. Declare it as a renderer, `"renderers": { "lab": { "root": "<checkout>/renderers/tower3d/out", "entry":
  "lab.html" } }`, and make the shelf entry `{ "label": "Lab", "renderer": "lab" }`.
- Tower 3D's pages fetch their models, the KayKit kit and the test film from `out/assets/` as they start, instead of
  carrying them inlined: `tower3d.js` goes from about 18 MB to 2 MB, and the four pages share one copy of the files.
- The prefab editor draws the workstation's real desk, monitor and chair where it drew ghost boxes, so what you place
  is what the office shows. A scene's guide can name a host model (`{ "model": "desk" }`). Drops land on faces, never
  on a guide's edge lines.
- The desk's own cactus and mug leave its model and become items of `desk_dress.json`, placed in the editor like any
  other prop. A model item can carry its own `theme`: the desk's grey return says so in its document.

## v1.40.0

Tower 3D's workers move by the board. No host restart, no config change, the renderer API unchanged. A checkout that
serves Tower 3D rebuilds it (`npm run tower3d`).

- More clips: eight more of KayKit's, and nine of Quaternius's Universal Animation Library (CC0) baked onto KayKit's
  Rig_Medium by the character packer, which takes the unpacked library as a sixth argument. The dresser plays any
  packed clip (`tool:dresser shot --pose <clip>`).
- Moments from the board: a failed worker flinches, then slumps; compacting casts a spell, a stuck worker picks a
  lock, a new subagent run is summoned, an idle worker the user types to talks; parties dance and mingle.
- Workers sit back into a chair pulled out for them and rise forward out of it, come and go by the side toward their
  way, turn gradually, and walk with their feet planted, at 1.1 m/s.

## v1.39.0

A prefab editor for Tower 3D's scenes, and scene documents that hold states and slots. No host restart, no config
change, the renderer API unchanged. A checkout that serves Tower 3D rebuilds it (`npm run tower3d`).

- Scene documents (`renderers/kaykit/src/scene.ts`) gain optional `id`s, `states` (named changes over the shared
  scene: remove, set, add, applied as a list in the document's order), `slots` (named places set by hand that code
  fills from the board: a person's, sitting or standing, or a thing's) and `guides` (ghost boxes for what the host
  draws itself). `tool:kaykit check` covers them and `render --states` draws a state. The playground's four desk
  scenes are one `prefabs/desk.json`, and the meeting nook has `seat_1..5`.
- Tower 3D's desk props come from `prefabs/desk_dress.json`, a state per status, and the places around a worker (the
  twin, subagents, logbook, papers, a reviewer's notebook) from its slots. Hand-placed props are no longer nudged per
  worker. The idle desk's cactus no longer cuts through the monitor.
- The editor (`renderers/tower3d/editor.html`, `npm run tool:editor -- serve [scene.json]`, `shot`): open any scene
  from a list, select models, placed prefabs and slots (people drawn as posed ghost workers), move, turn and scale
  them with a gizmo, snap, drop onto the surface below, add from the catalog, edit inside a prefab, edit per state,
  undo, and save after seeing each file's changed lines. `window.editor` drives it for agents. It needs the playground's
  catalog built (`npm run tool:kaykit -- build`).

## v1.38.0

A tool that checks a new Claude Code release against the tower. No host restart, no config change, the renderer API
unchanged. Nothing to restart: the tool runs from a checkout.

- `npm run tool:claude-check -- run` records, on the installed Claude, a scenario for every fixture of real Claude's
  in a throwaway system of its own (about 30 Haiku sessions, ~6 minutes), and reports what reads differently from the
  tested releases: the events and payload keys Claude posts against `test/claude-shapes.json`, each recording's
  statuses against its fixture's, the surfaces no fixture covers, what Claude's `sec-default` held back, and the
  release's changelog entries about those surfaces. It exits 0 when the release reads clean, and then raising the
  tested range is mechanical; `report` prints the last run again and `accept` takes its shapes as the baseline. The
  runbook `new-claude-release` says what stays human.

## v1.37.2

The tower is tested on Claude Code up to 2.1.301. No host restart, no config change, the renderer API unchanged.
Restart the tower (`tower down tower && tower up tower`) and a worker on 2.1.301 is no longer flagged untested.

- Claude Code 2.1.301 passed the runbook `new-claude-release`: nothing the tower reads changed. Inside a Team or
  Enterprise organization a compaction still starts from the classic `PreCompact`.

## v1.37.1

Fixes to the Changes view's hunk colouring, found testing v1.37.0 end to end. No host restart, no config change, the
renderer API unchanged. Restart the tower (`tower down tower && tower up tower`), rebuild Tower 3D
(`npm run tower3d`) and reload both.

- A hunk takes the colours of the code above it only where highlight.js reads that code right: a comment, or a string
  or fence that closes within the hunk. A stray `*` in Markdown no longer turns every hunk below it italic, nor does a
  regex in a template literal's `${}` turn the rest of a file into a string.
- The lines before hunks are capped by size: a minified line above a hunk no longer sends megabytes per poll and holds
  the page. A working tree's file is read only through its last hunk, never through a symlink or a fifo, and a file
  that fails to read goes without its lines instead of failing the read. A commit's files are read by blob id, fast on
  wide commits of deep paths.
- With `diff.submodule=log` in the user's git config, a moved submodule keeps its row and no longer breaks the file
  before it. A hub in a subdirectory of its repo gets the lines before its hunks, and a root commit since the base
  reads as added files where it failed the read.

Thanks to Carlos Bonetti.

## v1.37.0

The Changes view colours a hunk in the code it stands in. No host restart, no config change. The renderer API moves
to 1.58, additions only. Restart the tower (`tower down tower && tower up tower`), rebuild Tower 3D
(`npm run tower3d`) and reload both.

- A hunk that starts inside a comment or a string is coloured as one: an apostrophe in a JSDoc block no longer opens
  a string that runs through the code after it. Each hunk of a modified or renamed file carries the unchanged lines
  before it (`before` on `/changes` hunks), read from the working tree or the commit, within caps on lines and bytes
  per file and per read; a file past them is coloured hunk by hunk, as before.
- Blank context lines keep their line numbers when `diff.suppressBlankEmpty` is set in the user's git config.
- `/changes` answers a git failure as an error, which the panel shows with Read again, where it used to send an
  empty body.

Thanks to Carlos Bonetti.

## v1.36.2

The Mac app's icon has rounded corners on macOS before 26. No host restart, no config change, the renderer API
unchanged. Run `tower app` again to redraw the icon.

- Before macOS 26, `tower app` puts the icon on Apple's icon grid: the rounded square with a soft shadow, its corners
  transparent. Earlier versions showed a hard-edged square there. macOS 26 masks the icon itself and draws it as
  before. Thanks to Yuri Galindo.

## v1.36.1

A callsign typed with its number starts beside a worker of the same name. No host restart, no config change, the
renderer API unchanged. Restart the tower (`tower down tower && tower up tower`) and reload it.

- `PEDRINHO-12` is refused only while `PEDRINHO-12` itself is on duty, so it starts beside `PEDRINHO-33`. A bare
  `PEDRINHO` still takes its number at the start, so it's refused while any PEDRINHO is on duty, and the refusal
  suggests adding a number.

## v1.36.0

Name a worker yourself when you start it. No host restart, no config change. The renderer API moves to 1.57,
additions only. Restart the tower (`tower down tower && tower up tower`), rebuild Tower 3D (`npm run tower3d`) and
reload both; new workers pick up the handbook's new lines as they start.

- The New worker dialog has a **Callsign** field, under every place a worker can start. Type `ZECA` and the worker
  runs as `ZECA-` and the number its session gives it; type `ZECA-07` and it runs as `ZECA-07`. Left empty, it's drawn
  as before. A name a worker on duty already holds is refused, with who holds it. The callsign is chosen once: a
  resumed worker keeps it.
- The dialog's old "Name" field, the new worktree's folder, now reads **Worktree name**.
- `spawn` takes an optional `callsign`; `tower spawn --callsign <C>` and `tower hire … callsign <C>` pass it.

## v1.35.0

Floors fold to one line in the tower page's sidebar. No host restart, no config change, the renderer API unchanged.
Restart the tower (`tower down tower && tower up tower`), rebuild Tower 3D (`npm run tower3d`) and reload both.

- A press on a floor's sign folds it to one line: its waits on you, its offers and its workers on duty, each a lamp
  and a number. The choice is kept per viewer. A floor nobody has chosen for is open while a worker on it needs you,
  and folded otherwise. An open floor's sign stays at the top of the sidebar while its workers scroll under it.
  ⌥J, N and ⌥↑/↓ open the floor of the worker they land on, and fold it again when they move on.
- The New worker dialog lists every repo under "Main checkout": the list no longer stops at a fixed height with a
  scroll of its own. Tower 3D's dialog gets the same.

## v1.34.0

One button to end a worker, a limits chip, and red only for a worker that needs you. No host restart, no config
change. The renderer API moves to 1.56, additions only. Restart the tower (`tower down tower && tower up tower`),
rebuild Tower 3D (`npm run tower3d`) and reload both.

- **Send home** is the one way to end a worker in the tower page and Tower 3D: it ends the worker with every hire
  under it, the deepest first, and a worker with nobody under it ends alone. The board offers `send-home` on every
  worker now (a lone worker's is its own `kill`); `kill` stays on the API and `tower kill`. Its confirmation says what
  resuming later costs, and sending one worker home offers Resume in its toast.
- A stranded worker offers **resume** and **let go**; "resume all" still carries on the workers the host cut off
  mid-turn, and resumes the rest as they were. A selected stranded worker's actions show once, in the header.
- The sidebar's rate limits fold into one chip naming the tightest limit and its share; a click opens the full meters,
  "as of", extra usage and the probes.
- **Red means a worker needs you**: a question, a permission, a screen. A finished answer still waits on you and
  still counts, drawn calm; the count of waits is ringed, and "needs you" has its own count. New marks are drawn in
  the accent; problems (at risk, invalid, extra spent) in the broken tone; meters stay ink until a limit runs hot.
  Tower 3D's HUD, signs and directory follow the same rule.

## v1.33.0

A calmer tower page that holds up under a lot of data: the first pass from a design audit of the page on a busy
board. No host restart, no config change. The renderer API moves to 1.54, additions only. Restart the tower
(`tower down tower && tower up tower`), rebuild Tower 3D (`npm run tower3d`) and reload both. Thanks to Carlos
Bonetti for the header feedback.

- The worker header is one line. The move chips and the "now" line are gone: the sidebar and the terminal already say
  both, and the ⌥ move keys still work. The showings scroll sideways after the Terminal, Brief, Changes and Reviews
  tabs, with a fade on an edge that hides more, and the selected one scrolls into view. Tower 3D's desk tabs scroll
  the same way. "dismiss" sits beside the status it dismisses.
- The sidebar has bounds: a floor's drafts and kept trays list their newest 6, then "+N more", which opens the whole
  collection in the main pane. Shelf chips and trays keep to one line. The sidebar grows with the window, up to 28rem.
- The skyline fits any number of floors in one row, and a floor's sign never runs past its building.
- A card's time never gets cut off: its status word gives way first. A stranded worker reads "stranded", and its
  carry on, resume and let go show when it's selected or hovered. A hire under its hirer drops "hired by".
- The header counts use the cards' words, "done" and "failed".
- A stuck worker's pill is drawn as "needs you", readable in both schemes, and "offered" has a colour of its own.
- A subagent compacting during a manual `/compact` no longer leaves its worker reading `working`.
- Long unbroken words wrap inside a toast.

## v1.32.5

Tidy keeps a hire while the worker that hired it is on duty. No host restart, no config change, the renderer API
unchanged. Restart the tower (`tower down tower && tower up tower`) to pick it up.

- Tidy no longer offers to send home a hire whose hirer is still on duty, however finished it looks: a hire whose
  work isn't code (a spec, research, an advisor) reads as landed from its first minute. The hirer sends it home, or
  Tidy offers it once the hirer is gone. A reviewer stays while its author works. The hirer is followed through its
  resumes and across floors.
- For contributors: a sandbox's sessions run the sandbox checkout's own `tower` command, ahead of a global one.

## v1.32.4

New looks for Tower 3D's workers, made in the dresser. No host restart, no config change, the renderer API
unchanged. Rebuild Tower 3D (`npm run tower3d`) and reload it.

- Three outfits: `fixerclankr`, `mageskeleton` and `mechwizz`. No worker wears them yet: outfits join the mix only
  when `mix.outfits.share` rises above 0.
- Hats, glasses, the Clanker's top hat and beacon, the wand and the mug are fitted per head on the Clanker, the
  skeleton mage's skull and the Combat Mech, so they sit where they should on every worker wearing them.

## v1.32.3

Claude Code 2.1.300 is tested, and the board's "untested" notice clears. No host restart, no config change, the
renderer API unchanged. Each worker reads the mod as its Claude starts, so restart the tower
(`tower down tower && tower up tower`) and new or resumed workers pick it up.

- A compaction starts from Claude's classic `PreCompact` hook. Since 2.1.299, for a Team or Enterprise organization
  or a machine with managed settings, Claude's built-in `sec-default` mod keeps the mod event `session.compact` from
  every user mod, the tower's included, and a worker read `idle` in the middle of an automatic compaction. Only a
  manual `/compact` moves the status, so an idle compaction of a waiting worker keeps its wait.
- A subagent resumed through `SendMessage` reopens its run, where it was counted twice.
- `docs/usage.md` says what Claude's idle compaction does to a waiting worker, and how to turn it off.

## v1.32.2

Two small fixes to what renderers draw. No host restart, no config change, the renderer API unchanged. Restart the
tower (`tower down tower && tower up tower`) and reload it.

- A policy opened from the Policies panel has a back button beside its label, to the floor's policies.
- The Changes panel highlights JSX in TypeScript, and the scripts and styles embedded in html, where they read as
  plain text before.

## v1.32.1

Fixes found by the first real policy run. No host restart, no config change. The renderer API moves to 1.50, additions
only. Restart the tower (`tower down tower && tower up tower`) and reload it.

- `tower kill` takes a callsign as well as a session id.
- `tower <verb> --help` (or `-h`) prints every verb's usage, the user's verbs included.
- `tower home <CALLSIGN>` also sends home a worker in no crew, a policy's run for one: it ends, and can be resumed.
- A slot held because `live` is full shows under "Needs you", in `tower policies` and the Policies panel: which run
  holds it and since when. It doesn't ring.

## v1.32.0

Policies: standing work the tower starts on a schedule. A worker can also end its own session once its turn ends.
**config**: a floor runs policies once its config declares a `policies` collection. No host restart. The renderer API
moves to 1.49, additions only. Restart the tower (`tower down tower && tower up tower`), run `npm install` (croner is
new), rebuild Tower 3D (`npm run tower3d`) and reload it.

- A policy is a markdown item in a floor's `policies` collection: a `# Title` line, then a fenced `json` header, then
  the prose that becomes the worker's prompt. The header takes these keys:
  - `when`: a list of crons and a time zone. Only crons the tower can say in words are accepted.
  - `check`: a shell line run at the slot. Exit 0 means there is work.
  - `start`: `ask` or `auto`.
  - `live`: how many runs of the policy can work at once.
  - `hire`: the spawn verb's own fields.
  - `runner` and `x.<runner>`: for a runner of your own.

  An unknown key makes the policy invalid. `docs/config.md` and the handbook ("Policies and runs") describe it.
- The tower's runner checks each policy's slots every 30 s. It starts an `auto` policy whose current file is approved.
  Otherwise it offers the slot to you, open until the next slot. Any edit to a policy drops its approval.
- Each run is a fact in `streams/projects/<floor>/runs/`, and each approval is one in `approvals/`. Everything else is
  derived from those facts and the worker's own log.
- New commands:
  - `tower policies` lists each policy, its rule in words, the next slot and why it would or wouldn't run now.
  - `tower policies approve <tag>` approves the policy as its file reads now.
  - `tower policies run <tag>` starts a policy by hand.
  - `tower runs [<tag>] [--limit n]` lists a policy's latest runs, each with its latest answer cut short.

  `tower whoami` tells a run which policy started it.
- The tower page has a Policies panel per floor, opened from the line under the floor. It lists:
  - **Needs you:** an auto policy edited since its approval, or one turned invalid.
  - **Offered:** slots you can accept.
  - **Every policy:** its rule and next slot in words, its approval, live count and last run, with Run now and
    Approve buttons.

  Offers sit above the floor's workers. They count with the waits, `N` reaches them, and they ring with a sound of
  their own. A run's card says "run 3 · Bug hunt".
- `tower home <your own callsign>` sends a worker home once its current turn ends, keeping its last answer. A prompt
  sent before then cancels it, and the card reads "going home" meanwhile. A bare `tower home` is a usage error.

## v1.31.1

The shelf's file buttons draw their icon centred in the box on hover. No host restart, no config change. The renderer
API stays at 1.47. Restart the tower (`tower down tower && tower up tower`) and reload it.

## v1.31.0

Shelf entries offer the Finder and editor buttons the panels already have, for their folder and their files, and the
usage guide says what copy and paste do in a worker's terminal. No host restart, no config change. The renderer API
stays at 1.47. Restart the tower (`tower down tower && tower up tower`), rebuild Tower 3D (`npm run tower3d`) and reload it.

- A markdown glob's folder is on the shelf entry's head: `.regibyte/sessions/*.md` gives `.regibyte/sessions`. Each file
  the glob lists has its own buttons beside it, in the page and in Tower 3D's reader.
- An html page's head has its file and its folder.
- `docs/usage.md`: a worker's terminal is Claude Code's own screen, so drag to select and Ctrl+C copy (⌘C doesn't),
  and Ctrl+V pastes text and images.

## v1.30.0

The quota probe tells use outside the tower from the tower's own, reads a model's own week and extra usage, and
reads on request. No host restart, no config change. The renderer API moves to 1.47, additions. Restart the tower
(`tower down tower && tower up tower`), rebuild Tower 3D (`npm run tower3d`) and reload it.

- Outside use: a climb in the weekly quota between two consecutive probe answers, over a span in which no session
  made a model call, spent or had a turn, is use from outside the tower (claude.ai, the desktop app, a phone). The
  weekly budget's `outside` is this week's, `GET /stats` carries it for any window, and the Stats panel and The
  Week's cover show it. What 1% buys (`usdPerPercent`) now comes from the tower's own climb, outside use left out.
  Outside use during a span the tower also works counts as the tower's: the stat errs low.
- A model's own weekly limit, when the account has one, is on the board as `seven_day_<model>`, kept while its
  reading is fresh and its window hasn't reset. On such an account the quota probe reads every 10 minutes while
  sessions work too, so that week doesn't go stale while it is spent.
- Extra usage: `board.extraUsage`, drawn under the limits on the tower page and in Tower 3D's HUD once some is spent.
- `POST /probe/run` reads a probe now: offered as `run` on each probe, refused while off, while a read runs, or
  within 60 s of the last start. "Read now" on the tower page, a click on Tower 3D's lamp, `tower probes run
  <name>`.
- Fixed: a turn cut short by an exit no longer stays open for outside use.

## v1.29.0

A guide to the tower for new users and their Claudes, the probes' status everywhere, and The Week reads past weeks.
No host restart, no config change. The renderer API moves to 1.46, additions. Restart the tower
(`tower down tower && tower up tower`), rebuild Tower 3D (`npm run tower3d`) and reload it. Workers started after
the update know the new `tower:guide` skill.

- `docs/usage.md` opens with setting up your floors: a floor's hub, where sessions start and its notes live, and the
  repos it spans, granted as file access only, so their own `CLAUDE.md` and skills stay out. New sections: who's
  waiting on you, the brief, resume and carry on, Tidy, shells, Stats and The Week, Tower 3D. The README, `tower
  init` and `npm run setup` point at it. AGENTS.md, the README and `docs/config.md` said repos were passed as
  `--add-dir`: they are `permissions.additionalDirectories`.
- `tower:guide`, a third skill in the mod: ask any worker "show me how to use the tower" and it gives a tour of your
  own floors, shelf and collections, then offers one live demo, run only on a yes.
- A probe's status is on the board (`board.probes`: off, new, ok, failing, backing off or unavailable, its last read
  and error, when it is next due) and drawn under the limits in the tower page and Tower 3D. `GET /probe/<name>`
  and `tower.probe()` read one with its recent reads; `tower probes` lists them; `tower doctor` says whether the
  quota probe answered lately.
- Tidy archives a probe stream's closed months, gzipped in place. The row shows on every floor's Tidy; whichever
  floor applies it archives them.
- `GET /stats` carries `sessions`, each session's turns, agent-hours, spend, longest turn and longest wait in the
  window, and `weekly`, the weekly limit as last read in it. The Week draws a past week's quota, each worker's turns
  and spend, who holds the longest turn and the longest wait, and the most worker-hours.
- Test fixtures and the kb no longer carry paths from the maintainer's machine.

## v1.28.5

Name tags on the roof clear every guest's head. No host restart, no config change, the renderer API is unchanged.
Rebuild Tower 3D (`npm run tower3d`) and reload it.

- A party guest's callsign floats just over its head and what it wears there. It sat at one height for everyone,
  fit for the adventurers: on a Clanker or a mech it landed in the chest, and under a top hat, an antenna or a
  wizard's hat it hid behind the hat.

## v1.28.4

Typing in a session no longer stutters every 5 s. No host restart, no config change, the renderer API is unchanged.
Restart the tower (`tower down tower && tower up tower`).

- The board's git reads, every project dir every 5 s while a renderer is open, run on a thread of their own. Each
  git process they start held the tower's event loop about 3 ms on macOS, and a read starts hundreds: every
  keystroke and screen the tower relays waited behind them, up to half a second.
- A read asks git only what can change: each worktree's status and reflog, and each base's commit once per repo.
  Answers about commits are remembered, the 1024 asked for most recently. About half the git processes per read.
- At most 8 git processes run at once, across every verb and read.

## v1.28.3

Changes lists a repo's files in path order again when a worker adds a file. No host restart, no config change, the
renderer API is unchanged. Restart the tower (`tower down tower && tower up tower`). Thanks to Carlos Bonetti (#7).

- A repo's files are sorted by the path in each file's header (the new path for a rename), untracked files among the
  rest, in every scope: all, uncommitted and one commit. Before, every untracked file came after all tracked ones,
  and staging a file moved it.

## v1.28.2

The knowledge base's verify ranks what may be stale instead of hiding part of it. Nothing that runs changes: no host
restart, no config change, the renderer API is unchanged, and nothing needs a restart or a rebuild.

- `kb.mjs verify` keeps every suspect. First come those whose commits changed what an entity reads: an anchored
  symbol's lines, named in the line, or a file read whole. After them come those changed only elsewhere in the file.
  A ref read at line ranges alone counts only the commits inside them.
- `--symbols` is gone. Replayed over the 302 commits since v1.0.0, it hid 20 real changes, 8 of them claims that
  had become false, while dropping 41% of suspects. A pull request's kb warnings on CI now list them all.

## v1.28.1

The docs and the knowledge base agree with the code again. Nothing that runs changes: no host restart, no config
change, the renderer API is unchanged, and nothing needs a restart or a rebuild.

- The README says three renderers ship (the tower page, Tower 3D and The Week). `THIRD_PARTY.md` lists the KayKit
  character packs Tower 3D has vendored since v1.25.0, all CC0.
- `docs/config.md`: `tower config check` exits 1 only on a problem the tower can't take; only `reviews` means
  something to the tower itself. `docs/extending.md`: `whyNot` also answers `carry-on` and `let-go`, and
  `/changes/<id>` takes `scope=all`, the default.
- The kb has a `doc` type: the README, `THIRD_PARTY.md` and `docs/config.md`, `extending.md` and `usage.md` are
  entities that ref the code they restate, so `kb.mjs verify` flags them when it changes. The project and
  web-tower entities name The Week; `renderer-api` no longer states a version number; `releases` reads the
  changelog at its format rules, so `verify --symbols` stops flagging it on every release.


The Clanker family. No host restart, no config change, the renderer API is unchanged. Rebuild Tower 3D
(`npm run tower3d`) and reload it.

- The Clanker stands a head over a worker. He was drawn at 1.14 m, shorter than the adventurers, and is 1.82 m now.
- He comes in nine looks: the plain Clanker, Sentinel, Tinker, Brute, Clanksworth, Scout, Frostbyte, Sludge and
  King Bolt. Each is a colourway with its own eye glow, props worn in the slots (antennas, a top hat and a crown as
  `Hat`, a wrench and a sledgehammer as `Gear`, a drill, a cannon, a beacon and a canister as `Prop`), his exhausts
  as `Cape`, and an outfit `shape` that scales bones over the clips (Tinker's big head, Brute's arms, Scout's long
  legs). The dresser fits them like any part. The wardrobe's `mix.outfits.bodies` dresses every Clanker the mix rolls
  in one of the nine, picked from the session's id. The variants were generated by Claude from the CC0 Clanker
  (`renderers/tower3d/kaykit/Characters/README.md`).
- A Rig_Large body sits back against the chair's back rest, by its pelvis, with its hunch over the rest. The
  Clanker sat half a metre forward, off the seat's front edge.
- The Clanker's weight in `mix.bodies` is 4 (was 2): about 1 in 9 of the workers who aren't bots is a Clanker.
  This re-dresses those workers once.

## v1.27.0

More KayKit characters on the floor, the Clanker among them, and Tower 3D drawing again. No host restart, no config
change, the renderer API is unchanged. Rebuild Tower 3D (`npm run tower3d`) and reload it.

- Fixed: since v1.26.0 Tower 3D drew nothing. A dresser save had deleted the roof's bartender, whom Tower 3D dresses
  by name. He is back, and the outfits worn by name are locked: the dresser won't rename or delete them, and a
  wardrobe without them is refused on save and named on load.
- New characters (CC0): the four KayKit Skeletons, the Helpers and the Combat Mech, and the Clanker, the first worker
  on KayKit's big skeleton (Rig_Large). He sits, types, waves and dances on the same clips as everyone, retargeted to
  his frame. Their parts mix within a skeleton (a skeleton in a knight's helmet), each character keeps a head of its
  kind, and the Clanker and the mech come in two colourways. The dresser starts from any of them.
- `mix.bodies` is a weight per character: adventurers 6 each, the Clanker 2, the others 1, so about a quarter of the
  workers who aren't bots become a new character. This re-dresses that quarter of the floor once.
- `mix.named` gives an outfit to every worker whose callsign has a name. CLANKER is a new callsign, and every
  CLANKER is the Clanker. Adding the name renames about 1 in 181 sessions, past ones included.

## v1.26.0

Tower 3D's looks are data, and a character creator dresses them by hand. No host restart, no config change, the
renderer API is unchanged. Rebuild Tower 3D (`npm run tower3d`) and reload it.

- The wardrobe: `renderers/tower3d/wardrobe.json`, checked as Tower 3D loads. **Fits** move, turn and scale a worn
  piece over where it was made, by default and per head (or any part worn with it). **Outfits** are named looks (the
  roof's bartender and DJ among them). The **mix** is how the rest are hashed: the bot's share, each slot's chance and
  pool, and the palettes. Parts are a catalogue derived from the models, so a new part needs no code; the old hats and
  glasses are ordinary parts in a new `Hat` slot and in `Face`.
- Bodies, colours and hats are chosen by rendezvous like the other parts, so a part, colour or outfit added re-dresses
  only the workers it wins. This re-dresses the floor once.
- Hats sit on each head and glasses on the eyes; the glasses' and shades' temples reach the ears, and the glasses
  weigh a quarter of what they did.
- The dresser, `renderers/tower3d/dresser.html`: start from a body or randomize, pick a part per slot and colours from
  the palettes, pose the worker (seated in the office chair, typing, walking, dancing), and fit a piece with a gizmo
  (T, R, S) on every head of a line-up, each head saving its own fit. Keep looks as outfits, see what a save changes
  before it writes, and read the worker's draw calls and triangles. `npm run tool:dresser -- serve` opens it with saving
  to the file; `tool:dresser shot` renders it for agents.

## v1.25.2

v1.25.1's fix, read as `window.origin`: the same origin in a browser, and what the tower's checks run (v1.25.1 failed
them). Nothing else changes. Restart the tower (`tower down tower && tower up tower`) and reload.

## v1.25.1

Pages framed on a shelf reach the tower again, Tower 3D among them. No host restart, no config change, the renderer
API is unchanged. Restart the tower (`tower down tower && tower up tower`) and reload.

- v1.24.1 decided whether a page is relayed from `location.origin`, which is its URL's origin, the tower's, even in a
  sandboxed frame: a page framed on a shelf called the routes itself and CORS refused it (`/renderers`, `/origins`).
  `tower.js` now reads the page's own origin, `self.origin`, `null` in a sandboxed frame.

## v1.25.0

Tower 3D's workers are KayKit characters. No host restart, no config change, the renderer API is unchanged. Rebuild
Tower 3D (`npm run tower3d`) and reload it.

- Every worker is a KayKit adventurer on one rig (CC0), posed by KayKit's clips on the sim clock: typing at its desk,
  walking in and out, beside its author as a reviewer, dancing and serving on the roof. Its look is hashed from its
  session: a body, a head, hair, helm, cape and gear shown or swapped, its colours. The robot stays, on the same bones;
  the bean and the puff retire. A new pose fades in over the last.
- A worker sits by its own mesh, on the seat and against the back rest, and the office chair swivels with it when it
  turns to you. What it wears (glasses, the bartender's cap, the DJ's shades) fits its head.
- A parts kit to make new looks: `renderers/tower3d/parts/parts.blend`, five bodies wearing every part at once, the
  kit's atlases wired; `npm run tower3d:parts` exports what you model there into Tower 3D, refusing a part with what
  to fix. A part's slot is its name's prefix, so a new part needs no code, and adding one dresses only the share of
  workers it wins. Its README walks the loop.

## v1.24.1

A renderer opens framed. No host restart, no config change, the renderer API is unchanged. Restart the tower
(`tower down tower && tower up tower`).

- A renderer shown beside a worker, framed at the tower's origin, waited forever for a relay: `tower.js` now relays
  only when its page is framed at an origin of its own, and otherwise calls the routes itself.
- A renderer framed on a shelf runs at an opaque origin, where its ES modules (The Week's) were refused by CORS: a
  renderer's files are now readable from any origin, as the served modules already were.

## v1.24.0

The Week: a third renderer, the tower's week as a yearbook. No host restart, no config change, the renderer API is
unchanged (`GET /renderers` lists one more). Restart the tower (`tower down tower && tower up tower`), then open
`/r/week/`, or frame it on a shelf with `{ "label": "The Week", "renderer": "week" }`.

- The budget week, from one reset to the next, with ‹ › to earlier weeks and `#YYYY-MM-DD` to link one: a cover (the
  share of the weekly quota, spend, sessions, worker-hours, commits landed and lines), the class photo (every worker
  of the week by floor, the busiest first, each with a line of what it did), the week's rhythm (turns by day and hour,
  spend and commits per day), superlatives and a quote of the week. Every number is read from `/stats`, the archive
  and the board.
- A plain page, no build: a small renderer to start from. `docs/extending.md` now says what `/stats` and
  `/archive/<project>` answer, which reads `tower api` leaves out, and the formatters `/panels.js` serves.

## v1.23.0

Tower 3D's city follows the clock through the night. No host restart, no config change, the renderer API is
unchanged. Rebuild Tower 3D (`npm run tower3d`) and reload it.

- The city's lit windows keep office hours: they come on through dusk and go dark through the evening, a few burning
  all night and a few back on before dawn, each window by its own hours (on the GPU, the same frame for the same
  hour). Daytime is unchanged.
- Red warning lights flash on the parapets of the tallest towers, and the tower's own mast flashes with them.
- A few soft clouds drift over the city, pink at dusk and grey-blue at night.

## v1.22.0

Tower 3D's city has a neighbourhood. No host restart, no config change, the renderer API is unchanged. Rebuild
Tower 3D (`npm run tower3d`) and reload it.

- West of the tower, between the ring road and the towers: about 35 gabled houses on two curved lanes, some with
  porches, a few lit at night; an L-block, a stepped tower and a water tower on braced legs; and trees along the ring
  road. Generated at load from constants (`exterior/neighbourhood.ts`), six draw calls in all.

## v1.21.2

The note you carry in Tower 3D stays steady while you turn. No host restart, no config change, the renderer API is
unchanged. Rebuild Tower 3D (`npm run tower3d`) and reload it.

- Turning the mouse with a draft in hand made the note flicker: it followed how fast you turned frame by frame, which
  mouse events make uneven, while your hands smoothed it. The note now eases with your hands.

## v1.21.1

Tower 3D's landing rugs show whole again. No host restart, no config change, the renderer API is unchanged. Rebuild
Tower 3D (`npm run tower3d`) and reload it.

- The rug before each floor's elevator, with the floor's number, ran under the first row's desk rugs, which were drawn
  over it. It now ends before them, its number a little smaller to fit.

## v1.21.0

The tower reads your quota while no session runs, Tower 3D starts under a loading screen, and fixes across both
renderers. **host restart**: a pty's read error no longer takes the host down (`tower down`, then `tower up`; sessions
can be resumed). **config**: a new key, `probes`. The renderer API moves to 1.44, additions. Rebuild Tower 3D
(`npm run tower3d`). The tower folds every log once on its first start (the fold's code changed).

- Probes: the tower reads the account's weekly and 5-hour quota every 10 minutes while no session reports it, through
  the sessions' own `argv` (`claude -p` with only a usage request: no prompt, $0), and keeps each answer in
  `~/.tower/streams/system/probe.quota/`. The board's rate limits, the weekly budget and its pace read sessions and
  probes alike, so the budget has no holes while you're away; `board.rateLimitsFrom` says which read is newest. On by
  default; `probes.quota.off` turns it off. `streams/projects/` is reserved for a project's own streams (decision
  `probes`, API 1.44).
- `tower.relay(frame, url, …)` in `tower.js` frames a shelf page with the board and the API; the tower page relays
  through it, and Tower 3D's `html` shelf entries now get the board and the API too (they got neither). API 1.43.
- Tower 3D starts under a loading screen, the elevator panel lighting a floor per stage, and compiles its shaders
  before the first draw: the half-loaded city and most of the start's freeze are gone (decision `tower3d-start`).
- Tower 3D: walls, glass and shut landing doors stop your aim, so a shelf behind a wall no longer offers its acts.
  Shadows stay on while the camera flies home from a panel. The ✕ closes a review thread and a logbook. Far
  skyline buildings leave out detail thinner than a pixel, so they flicker less as you walk.
- A pty's read error ends that session or shell, never the host or the terms daemon.
- The tower page holds the next wait's row in place in its short layout too.
- Workers: a bare `tower kept` gives each collection's count and its 5 latest items (`tower kept <collection>` lists
  all); `tower <verb> --help`; `tower thread` names the repos a note's anchors take. CI lists a pull request's own kb
  suspects as warnings.

## v1.20.1

Tower 3D's floor signs read at night again. No host restart, no config change, the renderer API is unchanged.
Rebuild Tower 3D (`npm run tower3d`) and reload it.

- With the lighting on, the night's bloom spread over each landing's floor sign (the level's number and the project's
  name) and washed the lettering out. Signs are printed plates, not lights, so they no longer bloom.

## v1.20.0

Tower 3D's new look: a procedural city and shell, and a sun that follows the clock. No host restart, no config change,
the renderer API is unchanged. Rebuild Tower 3D (`npm run tower3d`) and reload it.

- The city around the tower is generated at load: tiered towers with windows, bands, cornices and roof plant. The
  building's shell has capped mullions, panelled spandrels and a coped parapet, and its roof carries plant in steel
  and bronze. These replace the box city and the old shell.
- Lighting, a new setting in Tower 3D's settings popover, on by default: the sun follows the clock, casts shadows and
  sets the toon bands, the interior keeps its own ceiling light, contact shadows ground what stands on your level,
  and at night what glows blooms. It costs GPU time (the night overview takes 11.9 ms against 7.8 ms without it), so
  Off lights everything with Tower 3D's old even light. It is kept in `tower.store` and applies on reload; a fixture
  page takes `?lighting=off` (decision `tower3d-look`).
- Known: shadows can reappear late after a dialog closes.

## v1.19.0

Workers keep their callsigns, new workers don't repeat the name of one on duty, and 74 more names. No host restart, no
config change, the renderer API is unchanged. Restart the tower (`tower down tower && tower up tower`).

- A worker's callsign is read from its log: the `--name` its first session's Claude ran under. Changing `callsigns`
  (or the tower's list) names new workers only; no worker named since 2026-10-04 is renamed, running or past, and a
  name taken out of the list keeps naming the workers that ran under it. Logs from before then still derive theirs
  from the list. 18 sessions from 2026-10-04/05 get back the names they ran under (decision `callsign-from-log`).
- A new worker's session id is drawn until its callsign's name is one no worker on duty holds: spawns, worktree cuts
  and forking resumes, from the tower and from `tower spawn`/`tower resume`. Workers on duty together share a name
  only once every name is held (decision `callsign-free-name`).
- `CALLSIGNS` grows from 81 to 155 names: MYCROFT, ADLER, the Musketeers to keep ATHOS company, PHOBOS for DEIMOS,
  ROOK and EIFFEL for the tower, and more. With a list of your own in the config, nothing changes.

## v1.18.0

A worker's kills, keys and `tower submit` prompts are named in the target's log, and the next wait stays in view
on the tower page. No host restart, no config change. The renderer API moves to 1.42, an addition. Restart the
tower (`tower down tower && tower up tower`).

- `kill` and `keys` take `by`, the acting worker's session id. With it, the tower appends `tower.kill` before a
  running session's kill, and `tower.keys` once per burst (again when another worker types, or after a minute), to
  the target's log; the fold keeps them as `facts.killedBy` and `facts.keyedBy`. The user's kills and keys carry no
  `by` and are never named (decision `worker-acts`). `tower home`, `tower kill` and `tower submit` name their caller
  from `TOWER_SESSION_ID`, so a worker's `tower submit` no longer counts as the user's prompt in Stats.
- Tower page: the selected row holds still while any of it is in sight, so the worker N went to stays in view when
  rows above it grow; otherwise the top row holds, as before.
- `npm run sandbox -- up` writes the sandbox's config only when it has none, and `--port` updates an existing one:
  keys set by hand survive.
- Dead code removed (`scripts/migrate-tower.ts`, a pre-v1.0 migration) and `noUnusedLocals` on; AGENTS.md lists
  the `live`, `keep`, `kept` and `read` verbs and the `keys` config key.

## v1.17.0

Hiring limits hold when a worker hires several at once, ⌥← / ⌥→ move by word in shells, and a round of small
failure paths closed. No host restart, no config change. The renderer API moves to 1.41, an addition. Restart the
tower (`tower down tower && tower up tower`) and run `npm ci` where you develop: esbuild and tsx moved to runtime
dependencies. A checkout's `tower` CLI asks the tower for hiring limits from now on, so restart the tower before the
next `tower hire`.

- The tower enforces the floor's `hiring` limits: `spawn` takes `hire: true` (with `by`), weighs it against every
  card, logs `tower.hire` in the hirer's log and counts it before the hirer's next hire is weighed. Parallel
  `tower hire` calls from one worker no longer all pass. A hire past the limits answers the new error `limited`
  (409). `tower review` is still never limited.
- ⌥← / ⌥→ in a browser terminal send readline's `ESC b` / `ESC f` (new keymap commands `word-left`, `word-right`,
  rebindable in `keys`): a shell moves by word instead of printing `D` / `C`, and Claude's prompt still does.
- `review/append` refuses a body that leaves a code fence open, which hid every later note in the thread.
- `marked` 18.1.0 (from 16.4.2): rendered markdown unchanged.
- Small failure paths: an unwatch waits for its watch, so no stream or terminal count is left open; a malformed `%`
  answers 400 and a directory under a shelf entry 404; one unreadable origin no longer fails `/origins` for every
  project; a repo without an origin can have its forks removed; `/stats` reads paths whatever `core.quotepath` says;
  `tower doctor` fails on git older than 2.38; a request the host or terms daemon leaves unanswered fails after 30 s,
  naming the daemon; a let-go session's tail closes; `@lydell/node-pty` is pinned exactly.

## v1.16.0

A worker's subagents, forks included, are on the board one by one: what each is, its task, whether it still runs,
and its tokens. No host restart, no config change. The renderer API moves to 1.40, an addition. Restart the tower
(`tower down tower && tower up tower`) and rebuild Tower 3D (`npm run tower3d`) where it is built. The mod changed:
each Claude reads it as it starts, so a worker already running is followed from its next resume.

- The mod posts `agent.spawn` once Claude started the subagent, with the `agentId` its loop's events carry. The
  bridge folds each into `facts.subagentRuns`: type, description, background, parent, model, start, its steps'
  tokens, and how its last turn ended (`answer`, or `aborted` when TaskStop stopped it). Cards carry the followed
  ones as `subagentRuns`, each `running` while its loop is mid-turn in a live session; `subagents` still counts
  them all.
- The tower page draws the running ones under their worker in the sidebar, a fork marked as the worker's twin; one
  that ends fades out. The worker's details list every run with its tokens. Tower 3D seats a running fork in a
  second chair at its worker's right, in the worker's look; the minis on a desk are now the subagents running, no
  longer every one the session started.
- `/cards.js` adds `satellitesOf`, `subagentTitle`, `subagentEnd`, `subagentTokens`, `tokenCount` and
  `SUBAGENT_FADE_MS`, for any renderer.

## v1.15.2

Claude Code 2.1.296 is tested: the board and `tower doctor` no longer flag it. It asks nothing of you: no host
restart, no config change. Restart the tower (`tower down tower && tower up tower`) to clear the notice.

- Every scenario of the fixture set recorded from Claude was recorded again on it and read the same as before
  (runbook `new-claude-release`): no event or field the bridge reads was renamed or lost. The surfaces no fixture
  covers were checked by hand: long prompts through `submit`, the peer registry, resume, the trust and sign-in
  screens, and the fullscreen TUI.

## v1.15.1

A review thread's new notes are new to whoever's view you're looking at. It asks nothing of you: no host restart, no
config change. The renderer API moves to 1.39, an addition. Restart the tower (`tower down tower && tower up tower`)
and rebuild Tower 3D (`npm run tower3d`) where it is built.

- An author and its reviewer take turns on one thread: in the reviewer's view, the author's notes since the
  reviewer's last are new; in the author's, the reviewer's are. Tower 3D's reviewer desk marked what was new to the
  author; it now reads as the reviewer, as the tower page does. The floor's pigeonhole reads as the worker on duty in
  that checkout. Tower 3D's Reviews tab finds anchors in the desk worker's own Changes.
- Both renderers build the Reviews view with one shared builder (`threadViewOf`, `cardThread`, `floorThread` in
  `/panels.js`; `sendTarget` in `/cards.js`).

## v1.15.0

**Host restart.** Workers the host cut off carry on, and the host and terms daemons never die on bad input. No config
change; the renderer API moves to 1.38, an addition. Restart the tower (`tower down tower && tower up tower`) and
rebuild Tower 3D (`npm run tower3d`) where it is built. The host and terms fixes take effect when you restart them
(`tower down`, then `tower up`), which ends every running session and shell; each session can be resumed, and those
cut off mid-turn now say so.

- A worker that was mid-turn (working, compacting or asking permission) when the host stopped reads "stopped
  mid-turn" (or "lost mid-turn"), and offers **Carry on** beside Resume: it resumes the conversation with "You were
  cut off mid-turn when the tower's host stopped. Carry on where you left off." The floor's Resume all carries on
  the cut-off workers and plainly resumes the rest, listing which is which. `tower resume <id> --carry-on` does the
  same. The board carries `card.cutOff`, and `resume` takes an optional `prompt`.
- The host's sockets and the terms daemon's answer input that isn't a JSON object, or a message they don't know,
  with an error and keep serving; one such message used to end every session (or every shell).
- Terminal sizes are whole numbers from 1 to 1000: a fractional or huge size used to end the terms daemon, or break
  a session's screen for good.
- A write or resize the terminal refuses is not logged, and letting a worker go cuts a line a dead host left half
  written instead of turning it into a line that isn't JSON.

## v1.14.1

Finished sessions' screens open at once too. It asks nothing of you: no host restart, no config change, no API change.
Restart the tower (`tower down tower && tower up tower`).

- A session that has ended has a last frame that never changes: the tower computes it once and keeps it in memory
  (the last 500), so reopening one takes milliseconds where a long log took a third of a second each time. Nothing is
  stored.

## v1.14.0

Screens open at once. It asks nothing of you: no host restart, no config change, no API change. Restart the tower
(`tower down tower && tower up tower`).

- A running session's screen is one live mirror in the tower, shared by everyone watching it: the first viewer builds
  it from the log, later viewers are sent its screen in milliseconds instead of a replay of the whole log, and it is
  kept 30 s after its last viewer leaves, so switching back or reconnecting finds it built. Tower 3D, which opens a
  screen per monitor, reloads in a few milliseconds where it took about a second on a busy floor. Nothing is stored.
- A session with more than ~50 MB of output opens its screen: its replay used to be cut short by the terminal.

## v1.13.1

The tower stays up through rare failures. It asks nothing of you: no host restart, no config change, no API change.
Restart the tower (`tower down tower && tower up tower`); its first start refolds every log's checkpoint once.

- A screen or shell that fails to open answers the viewer with an error; it used to end the tower moments later.
- A poll or a watcher that fails says so in `tower.log` and runs again on the next tick or change. A watch of the
  sessions, collections or config directory that fails ends the tower with the reason, instead of serving a board
  that no longer moves.
- A reply from the host or the terms daemon that isn't JSON fails that one request.
- A prompt from a worker (`tower hire`, `send`, `review`) on a host too old to record who sent it is refused before
  anything is typed.
- A log line that isn't JSON (a write cut short) marks its session broken, as decision `broken-logs` says; it used to
  end the tower, and again on every start.
- A viewer that stops reading (a suspended tab, a frozen web view) is closed after 30 s of reading nothing, or once
  64 MB wait for it, and reconnects from fresh snapshots; a board viewer behind is sent the newest board. The tower
  used to queue everything for it, without limit.

## v1.13.0

The tower's git can't lose your work. It asks nothing of you: no host restart, no config change. The renderer API
moves to 1.37, an addition. Restart the tower (`tower down tower && tower up tower`) and rebuild Tower 3D (`npm run
tower3d`) where it is built.

- New files count as uncommitted whatever your git config says: with `status.showUntrackedFiles=no`, a worktree
  holding only new files read clean, and Tidy or Remove deleted them. Every git call the tower makes now pins the
  config that changes what it reads.
- A branch is deleted only at the commit the tower judged it by: one that moved since (a commit made in between) is
  kept, and the reply names it. Remove, Prune, Delete and Discard answer `kept`, and Tidy lists such branches as
  skipped; both renderers say so in their toast.
- The tower deletes only branches it cut (a `towerBase` record). A worktree made by hand under `.worktrees/` loses
  only its folder, never its branch.
- Every git call stops past a timeout (60 s; 10 min for writing or removing a whole worktree), its hooks with it: a
  hung hook or fsmonitor fails one verb and names it, instead of holding every verb on every floor.

## v1.12.0

Changes compares one slice of a worker's work, and every pull request is checked. It asks nothing of you: no host
restart, no config change. The renderer API moves to 1.36, an addition. Restart the tower (`tower down tower && tower
up tower`) and rebuild Tower 3D (`npm run tower3d`) where it is built. Thanks to Carlos Bonetti (#5).

- Changes has a compare picker in its head, on the tower page and on Tower 3D's desk panel: All changes since the
  base (as before), Uncommitted, or one commit since the base, newest first. It shows while a repo has commits since
  its base. Viewed marks are kept per scope; notes are picked on All and Uncommitted, never on a commit.
- `GET /changes/<id>?scope=all|uncommitted|<commit>`: each repo carries its `commits` since the base and `shows`,
  the scope it drew.
- CI runs on every pull request and on main: the release's checks, then a clean tree and `kb verify`. The served
  modules' test now fails on any change to `test/served-exports.json` instead of rewriting it; `npm run
  served:update` writes it.

## v1.11.2

Tower 3D takes the mouse in Tower.app. It asks nothing of you: no host restart, no config change, no API change, and
the tower needs no restart. If you use the app, quit it (⌘Q) and run `tower app` again.

- A click in Tower 3D, opened in the app's window or framed on its shelf, locks the mouse for walking and looking.
  WebKit gives pointer lock to a page only when the app hosting it grants it, and the app now does; until then every
  click said "Pointer lock requires the window to have focus".

## v1.11.1

Tower.app starts nothing. It asks nothing of you: no host restart, no config change, no API change, and the tower
needs no restart. If you use the app, quit it (⌘Q) and run `tower app` again.

- Start the system from a terminal with `tower up`, as without the app; then `tower app` shows it. Opened with the
  system down, the window says what to run and opens the tower by itself once it answers. Started by the app, the
  daemons and every session under them asked macOS for Documents, Desktop and Downloads in the app's name, again
  after each rebuild; started from a terminal, they stay the terminal's.

## v1.11.0

The tower as a Mac app, opt-in beside the browser, and typing an apostrophe on a dead-key layout in Safari. It asks
nothing of you: no host restart, no config change, no API change. Restart the tower (`tower down tower && tower up
tower`) and rebuild Tower 3D (`npm run tower3d`) where it is built. Thanks to Carlos Bonetti (#4).

- `tower app` builds `apps/macos` from your checkout (it needs the Swift compiler: `xcode-select --install`) and
  opens it: the tower in a window of its own, which starts the system as `tower up` does and shows who waits on you
  on its Dock icon, in notifications and in the menu bar, in the tower page's words and less the waits you
  dismissed. Quitting it leaves the system running. A sandbox's config gets an app of its own. The browser stays
  the default and nothing changes if you never run it.
- macOS holds whatever starts the daemons responsible for their access to Documents, Desktop and Downloads, and
  takes a rebuilt app for a new one, so it asks again after each rebuild. If your repos live there, run `tower up`
  from a terminal first: the app then shows the system it finds, and the grants stay the terminal's.
- In Safari (and the app), on a layout whose apostrophe is a dead key (Brazilian, US International), `user's` typed
  into a terminal arrived as `user'`: WebKit reports the dead key and the next one as a single key. Both renderers
  and the docked shells now type both. Chrome was never affected.
- The release checks that the app's Swift sources compile.

## v1.10.0

Marking a file Viewed in the Changes view keeps your place. It asks nothing of you: no host restart, no config change
(API 1.34 → 1.35, additions only). Restart the tower (`tower down tower && tower up tower`) and rebuild Tower 3D
(`npm run tower3d`) where it is built. Thanks to Carlos Bonetti (#3).

- Marking a file Viewed, or folding it by its caret, while you read inside its diff (its header stuck under the
  panel's head) scrolls back to that file's header, so the next file follows right below. The scroll used to stay
  put, leaving you as far past the next file as the fold took away. A file whose header was not stuck does not move.
  Both renderers.
- `/panels.js` serves `keepingFileTop(el, key, write)`, for a renderer's own Changes panel (API 1.35).

## v1.9.0

**host restart.** Sessions and shells no longer inherit the terminal `tower up` was run from. No config change, no
API change. Restart everything (`tower down`, then `tower up`): it ends every session and shell, and sessions can be
resumed.

- A session's and a shell's environment drop the launching terminal's identity: `TERM_PROGRAM`,
  `TERM_PROGRAM_VERSION`, `VSCODE_*`, `CURSOR_*`, `ITERM_*`, `GHOSTTY_*`, `KITTY_*`, `WEZTERM_*`, `TMUX` and the like.
  Started from VS Code's or Cursor's terminal, every Claude believed it ran in an editor's xterm.js and scrolled for
  one: a flick moved many times its travel and the last ~30 rows eased in after the wheel stopped. Now the transcript
  follows the wheel about one to one and stops when it stops, and `/scroll-speed` matters little. `GIT_ASKPASS` goes
  with `VSCODE_*` (it reaches the running editor through them): git in a session falls back to your credential
  helper. The config's `env` can set any of these again.

## v1.8.0

Scrolling a session's terminal follows your mouse and trackpad. It asks nothing of you: no host restart, no config
change (API 1.33 → 1.34, additions only). Restart the tower (`tower down tower && tower up tower`) and rebuild Tower
3D (`npm run tower3d`) where it is built.

- A session's terminal sends the wheel to Claude itself, in both renderers: one wheel report per row your finger
  travels, at the terminal's own row height, the remainder carried to the next event. xterm.js sent one report per
  wheel event however far it went and damped a trackpad's small movements, so a flick reached Claude as about a
  quarter of its travel and a slow stroke started late and stopped early. Claude's `/scroll-speed` now scales the
  travel, from your finger's: leave it on auto or set it to taste. A shell's terminal keeps xterm's wheel.
- `/terminal.js` serves `reportWheel(term, send)`, for a renderer's own Claude terminals (API 1.34).

## v1.7.0

The Changes panel marks the words an edited line changed, as GitHub does. It asks nothing of you: no host restart, no
config change (API 1.32 → 1.33, additions only). Run `npm ci` (a new dependency, `diff`), restart the tower
(`tower down tower && tower up tower`) and rebuild Tower 3D (`npm run tower3d`) where it is built.

- Word marks, in both layouts and both renderers (PR #2 by @CarlosBonetti). Each removed line and the added line
  `splitRows` sets beside it are diffed by token with jsdiff (`diff` 9, BSD-3), and the changed words are marked over
  the syntax colours. A pair sharing less than half its characters (`WORDS_ALIKE`) reads as rewritten, and lines over
  1000 characters (`WORDS_LONGEST`) as data: neither is marked. The diff gives up past `WORDS_EDITS` tokens changed,
  so a large rewrite costs little.
- New tokens `addedWord` and `removedWord` in both schemes; a few syntax colours moved one step and the dark line
  washes are slightly darker, every pair still at AA.
- `/panels.js` serves `wordRanges`, `markRanges`, `WORDS_ALIKE`, `WORDS_EDITS` and `WORDS_LONGEST` (API 1.33).

## v1.6.0

The Changes panel draws a diff side by side, and its head stays put while the diff scrolls. It asks nothing of you:
no host restart, no config change (API 1.31 → 1.32, additions only). Restart the tower (`tower down tower && tower up
tower`) and rebuild Tower 3D (`npm run tower3d`) where it is built.

- Unified · Split, in both renderers (PR #1 by @CarlosBonetti, the first from outside). A segmented control in the
  Changes head (`data-changes-layout`) draws each file's diff as one column or with the old side on the left and the
  new on the right: a context line on both sides, each run of removed lines beside the run of added lines after it,
  long lines wrapped so the sides stay aligned. The choice is kept in `tower.store` under `changes.layout`, Unified
  until one is made. Picking lines to note, the note box and anchors work the same in split: a drag or ⇧-click from
  one side to the other picks the rows between them in unified order.
- The Changes head with the layout and Read again sticks to the top while the diff scrolls, each file's header just
  below it, and an anchor's jump to a file no longer lands under the head.
- `/panels.js` serves `DiffLayout`'s names (`DIFF_LAYOUTS`, `DIFF_LAYOUT_KEY`, `DIFF_LAYOUT_LABEL`,
  `DIFF_LAYOUT_MEANS`) and `splitRows`, a file's rows side by side as indexes into `fileRows` (API 1.32);
  `changesHtml` takes a `layout`.

## v1.5.0

The stats tell the user's prompts from the workers', the weekly budget says whether today's spending lasts, and
agents can read the board's shape from `tower api`. It asks nothing of you: no host restart, no config change (API
1.28 → 1.31, additions only). Restart the tower (`tower down tower && tower up tower`), and run `npm ci` in a checkout
you develop in (a new dev dependency).

- A prompt a worker types through the tower is the worker's (API 1.31). `submit` and `spawn` take `by`, the requesting
  worker's session id; the tower appends a `tower.prompt` fact to the target's log before the prompt reaches it, and
  the fold counts that prompt as from workers (`peer`), answering no wait. `tower hire`, `tower review` and `tower send`
  pass it, so a hire's brief and a pointer to review notes no longer count as the user's prompts or waits. The card
  still shows a hired worker's brief as its prompt. Logs before this release keep their counts. The Stats panel's
  "prompts from you" adds the user's prompts per commit landed.
- The weekly budget's pace (API 1.29): `budget.pace` on `/stats` and `board.today`, `{perDay, runsOutAt?}`: the even
  daily spend that lasts until the reset, and when today's rate runs out what is left, only when that comes first
  (today's rate measured over an hour at least). The Stats panel's "left this week" and Tower 3D's Today board and roof
  draw it (`paceWords` in `/cards.js`).
- The board in `tower api` (API 1.30). `/schema` gains `streams`: `board` with how to read one event and its message
  (`{v, board}`) as a JSON Schema generated from the board's types and their docs (`src/shared/board.schema.json`,
  `npm run schema:board`, held by a test), and one line each for the screen, terminal, shell and mux streams.
  `tower api` lists them; `tower api board` prints the board's.
- The handbook says mechanical hires (landing, kb verify, cleanups, a changelog, a change fully specified) go to
  `model sonnet`.

## v1.4.1

A fix to v1.4.0's archive. It asks nothing of you: no host restart, no config change, no API change.

- A floor's archive reads its crews head first, in both renderers: a worker, then its hires and reviewers indented
  under it in the order they were hired, as a crew on duty reads. v1.4.0 drew each crew above the worker it reports
  to, so an indent seemed to belong to the row above it and a reviewer to the worker before its author. Crews still go
  by their latest start, the newest first.

## v1.4.0

Work that landed edited no longer reads as at risk, work that never landed can be thrown away on purpose, the archive
keeps crews together, and Tower 3D catches up with the page on letting go, presses and shells. It asks nothing of you:
no host restart, no config change (API 1.25 → 1.28, additions only).

- Work that landed edited, and work thrown away on purpose (API 1.26, additions only). A branch whose commits landed as
  cherry-picked, amended, renumbered or conflict-resolved copies is `carried`: every commit missing from its base has
  a copy there with the same author, author date and subject, committed no earlier (one amended on the branch after it
  landed stays at risk). Such a worktree reads `carried` ("landed, edited"), a kept branch `carried: true`, each with
  `carried: {commits, edited}` per repo; each is removed by its own `remove` or `delete`, never by Tidy all, after a
  look at `GET /landing?project&branch` (`tower.landing`): each edited commit, its copy and `git range-diff`. The
  card's `checkoutState` counts it as landed, with `edited` and `branch`. A new verb, `worktree/discard`, throws away
  an `at-risk` worktree as shown (`held`: each repo's head and uncommitted count, refused once either moved): its tips
  (uncommitted files committed on top) are noted on its review thread, recoverable with `git branch` until git
  collects them, then it is removed with force, its branches deleted and its thread filed. The tower page draws
  both, and Tower 3D does too.
- A floor's archive goes by crew (API 1.27): in both renderers a coordinator's hires are listed above it, indented a
  step per depth, crews by their latest start, the newest first, and a worker's earlier lives after its latest. A filter
  keeps the order. `/cards.js` adds `pastCrews`, `pastMatching` and `pastSize`. Tower 3D's archive list no longer runs
  past its panel.
- Tower 3D lets a stranded worker go (API 1.28 for this item and the three below, additions to `/cards.js` only): Let go beside Resume in its desk panel, X held at its desk in the world, and a floor panel's
  "resume all N stranded", each asked first the way the page asks. `/cards.js` adds `letGoAsk`,
  `letGoneLine`, `resumeAllAsk` and `resumeStranded`, the words and the loop both renderers share.
- Tower 3D's destructive buttons press through `/press.js`: busy until the tower answers, the second press's "sure?"
  showing the page's own question in its tip, a toast after killing a shell, and ending one leftover process at once,
  as the page does. `/cards.js` adds the questions both renderers ask (`sendHomeAsk`, `reapAsk`, `killShellAsk`,
  `shellWhere`, `tidyRowAsk`, `tidyAllAsk`).
- Tower 3D picks where a new shell starts: T at a floor's console opens every floor's hub, repos and worktrees
  (`shellPlaces`), that floor's first, picked with the arrows and Enter or the mouse; you are taken to the new shell's
  kiosk, on its own floor. The floor panel's shell buttons come from the same places.
- Tower 3D draws work that landed edited and work thrown away: a carried worktree or kept branch reads "landed,
  edited" with what landing changed (`tower.landing`, in a dialog, also from the settled line of Changes and Reviews),
  and the floor panel lists them under "landed edited", each removed on its own; an at-risk worktree offers discard,
  asked with `discardAsk` and signed with your name. Its worktree verbs now ask the page's questions: `/cards.js`
  serves `WORKTREE_ASK` and `WORKTREE_DONE`, and the page's Tidy asks through `tidyRowAsk` and `tidyAllAsk`. The
  landing dialog's look moves into `panelsCss`.

## v1.3.0

Follow-ups to v1.2.0: work that has landed says so, other workers' messages show in the brief, one icon set for both
renderers, and Tower 3D catches up with the page. It asks nothing of you: no host restart, no config change (API
1.18 → 1.25, additions only).

- Reviews and Changes on landed work (API 1.20, 1.24): each card says where its checkout's work stands
  (`checkoutState`: `live`, `landed` on its base, or `gone` with its worktree; `empty` when its branches made no
  commits of their own, from git's new `own` count) and where its review thread's does (`threadState`, with the thread
  Tidy filed). The card and each floor thread offer `note`, and the card `review`, only while that work goes on;
  `card.unseen` leaves out threads on landed work. A landed worker's Reviews read its thread under a line saying it
  landed, and its Changes say "Landed on <base>", "Nothing to land" or "Worktree removed" instead of an empty diff.
  `POST /review/append` still takes any checkout; `tower review` refuses landed work with the reason. `/panels.js`
  adds `threadItemFiles`.
- Tidy keeps a stranded worker's worktree: a worker the host stopped or lost holds its worktree until it is resumed or
  let go, so Tidy, a row's Tidy and the worktree verbs no longer remove the folder its resume needs.
- A worker's brief shows what other workers sent it by `SendMessage` as their own bubbles, named by the sender's
  callsign, beside the user's prompts and Claude's answers, in both renderers and in `tower agent`; they count toward
  `brief.pairs` (API 1.21: a turn of `/conversations/<id>` gains `from`). Stats' "from workers" no longer counts a
  subagent's hand-back.
- A resumed session given no prompt of its own is marked "resumed, no new turns" in the brief and on Tower 3D's
  session chips (API 1.19: `/brief.js` adds `resumedIdle` and `RESUMED_IDLE`).
- One SVG icon set (API 1.22, 1.25): the glyphs that stood for icons came from fallback fonts at their own weights and
  baselines. Both renderers draw `ICON` (`back`, `music` and `silent` new in 1.25); every close is one `.icon-btn`,
  every control at least `--control` (24 px), one selected look (`--selected`) for cards and tabs, panel gutters on
  the spacing scale.
- Toasts: one told again while it shows merges into it with a count (×2), and the stack is one aligned column.
- A file's Finder and editor controls are buttons named for the file wherever they sit outside another button
  (API 1.23: `/panels.js` adds `fileSpansHtml`). The new-worker form waits for its Start: busy until the spawn
  answers, closing on the new worker or saying why in the form, in both renderers.
- Copy works inside framed pages: the tower page's shelf frame, `html` items and shown files allow `clipboard-write`,
  as do Tower 3D's frames of shelf pages and shown files.
- Tower 3D's logbook reader shows the last screen and the logbook on two tabs, each the whole panel.
- Tower 3D catches up with the page: Tidy one row at a time, verbs held back listed with why, the archive's failed
  read with Read again, the keymap's pane keys and its sheet in the pause card, the shared toasts (Resume after
  sending home, Undo after deleting a draft), a tray per collection with an item reader, and an unsent prompt kept as
  a draft.

## v1.2.0

The second polish pass on the tower page, on the user's decisions from the first: a keymap, a chat brief, your own
faces and text size, collections everywhere, and the host able to let a stranded worker go. It asks a **host
restart** (letting go needs host protocol 2; everything else works before it) and adds a **config** key, `keys`.

- **host restart** Let a stranded worker go (API 1.16): a worker the host stopped or lost leaves duty for the archive,
  still resumable, from its card's `let-go` (the page's "let go", `POST /let-go`, `tower let-go <CALLSIGN>`). The host
  appends it as a `tower.letGo` fact through a new control message (host protocol 2); until the host is restarted,
  letting go answers that the running host is too old. A floor with stranded workers offers "resume all N", asked
  first with the list, and a worktree's row names the workers in it, each a link, with ↻ for its last worker.
- Every explanation in the tower page, the shared views and Tower 3D's HUD and panels is a `data-tip`, shown by the
  shared tooltip on hover and on keyboard focus; icon-only controls carry an `aria-label`. `title` stays only on
  iframes and markdown links. A renderer that draws the shared views without `watchTips` (`/tips.js`) shows none of
  their tips. The tower page's review threads and shelf files are buttons, and the dock's grip resizes the shells
  with ↑ and ↓. No tip shows while a button is held, so a drag across line numbers stays clear.
- **config** One shared keymap: every key the tower page answers is a command in `/keymap.js` (API 1.11), with its
  default chords, and the config's new `keys` rebinds or unbinds any of them by id (`docs/config.md`, checked by
  `tower config check`); the board carries the result as `board.keys`, and the `?` sheet, tooltips and
  `aria-keyshortcuts` are drawn from it. ⌥Esc leaves a terminal, back to where focus was before it, and ⌃1–4 show the
  selected worker's Terminal, Brief, Changes and Reviews, from inside the terminal too. Tower 3D moves by the same
  keys. `MOVE_KEYS` and `moveOfKey` are deprecated for `commandOf` over `board.keys`.
- A past session's screen (the tower page's terminal of an exited worker, Tower 3D's logbook replay, `tower screen`)
  is its final frame, the conversation and status line as Claude last drew them, no longer the empty screen and resume
  line Claude leaves as it exits the alternate screen.
- A review note picks a range of lines in Changes by dragging across line numbers as well as by ⇧-click, in the
  tower page and Tower 3D's desk; a range stays within one hunk. `/panels.js` (API 1.15) adds `spanned`, the pick of
  a drag, `watchPickDrag`, which wires the gesture, and `picking` on `ChangesView`, which holds the note box until the
  drop.
- Every press is answered. A button that asks the tower something stays busy until the reply, a bar sweeping along
  its foot, and a second press does nothing; every button sinks when pressed and fades when held (`/design.css`,
  `pressing` in the new `/press.js`). Toasts stack, wait while the pointer or focus is on them, and can carry an
  action (the new `/toasts.js`): after Kill, Resume; after deleting a draft, which no longer asks first, Undo, which
  puts its file back under its own id through the new verb `collection/restore` (API 1.17).
- The brief reads as a chat, drawn inline by the tower page and Tower 3D's Logbook: your prompts and Claude's answers
  as bubbles, oldest to newest, each with when Claude answered and how long it took (a turn's `answeredAt`). Long
  answers fold behind "show all"; every bubble and code block has a copy button, and code blocks are highlighted.
  Rendered or raw is a per-viewer setting (`tower.store` `brief.markdown`, also in the settings popover). Review notes
  render as markdown (API 1.12).
- Your appearance is one record per browser, `tower.prefs` in `/tower.js` (`get`, `set`, `on`, `attributes`): the
  scheme, the text, heading and code faces (any face installed on your computer, by name), the terminal's font size,
  motion and contrast, applied before the page paints, synced across tabs and sent to framed pages. The settings
  popover gains Type and Accessibility, drawn from `PREF_SECTIONS` in `/settings.js`. Terminals draw in the code face
  at the chosen size; a driven terminal's session gets the columns and rows that size leaves. New modules `/prefs.js`
  and `/terminal.js` (API 1.13). `tower.schemeChoice`, `tower.chooseScheme`, the framed `scheme` verb and
  `themeSection` are deprecated, kept until a major.
- A session log holding an event the tower can't fold no longer takes the tower down: that session reads broken, with
  the reason as its gist and on hover (`Card.broken`, `statusTitle` in `/cards.js`), its facts stopped at the event;
  every other session lives on, and it can still be killed, resumed or let go. `tower ls` says it (API 1.14).
- Every collection a floor keeps has a tray in the tower page: its items by title, tag, who kept them and when, opened
  by kind (markdown, html framed without the API, images, text), deleted only when asked. Threads Tidy filed are under
  the threads tray. A New worker prompt closed with Cancel or Esc, or whose start fails, is kept as a draft. ✎ beside
  a floor's + starts a new draft, and + in the shell dock starts a shell in any of a floor's directories (API 1.10:
  `/items.js`).
- Text follows the browser's text size and a new Text size setting (Accessibility: 90–150%): every size is a step of
  one rem type scale (`--fs-*`), spacing a 4 px scale (`--sp-*`), and the small uppercase label one `.eyebrow` (API
  1.18). Overpass sits on its line without per-rule nudges. The tower page holds at 200% zoom: under 900 px the
  sidebar is a rail that ⌘B opens over the main pane, and the worker bar wraps. Terminals keep the Terminal size.

## v1.1.0

A polish pass on the tower page, from five audits of it: what it looks like, what it lets you do, the keyboard and
screen readers, its settings, and the brief.

- Markdown is drawn through one served module, `/markdown.js`, safe for Claude's words: raw HTML in an answer shows as
  its text (Claude's `<details>` and `<br>` included), links go only to http(s), mailto or relative paths, images come
  only from the tower, and a remote image becomes a link. Shelf and shown files keep their HTML inside script-less
  frames, and the shelf no longer follows a `javascript:` link.
- Resume refuses a conversation a running session already holds, and the tower runs resumes one at a time; `tower
  resume` goes through it while it runs. A double press on Resume or Review starts one.
- Tidy one thing at a time: every Tidy row has its own ⌫, asked first. Tidy all is a button and asks first; worktree
  remove, forget and branch delete ask, and say what they did. Kill's confirm says what killing costs.
- When the tower stops answering, every renderer says so, holds what it can't run, and reconnects when it is back; the
  tower page dims the board, stops its clocks and reads the host as unknown. A read that fails offers Read again. A
  verb the host or the terms daemon can't run is drawn disabled, with the reason.
- The tower page by keyboard and screen reader: workers are links (`#<id>`, Back works), the panes are tabs with the
  arrow keys, the terminal leaves the Tab order under another pane, waits and toasts are announced, and every icon
  button has a name.
- Every colour pair the renderers draw reaches WCAG AA in both schemes, with the hues kept; `npm run tool:contrast`
  measures them.
- The tooltip waits for the pointer to rest and fades in and out; keyboard focus shows it at once, reduced motion
  without the fade.
- Words: plurals, a resume of the same worker names its earlier session, and a stranded worker reads "lost" or
  "stopped" in the colour it shows. The tower page keeps its view state in `tower.store`, where a sibling renderer
  reads it.
- API 1.4: a `tidyRows` row carries `call`, the call that tidies only it; `POST /tidy` takes any part of the plan.
- API 1.5: `/markdown.js`: `markdownHtml` for Claude's and workers' words, `documentHtml` for a file framed without
  scripts, `safeHref`, `imagePath`.
- API 1.6: `keepingFocus` in `/panels.js`; `waitsBeganLine` and `WAIT_SAID` in `/cards.js`.
- API 1.7: contrast tokens: text and on-colours per scheme, `deco`, `lineStrong`. `onAttention` is deprecated, kept
  until a major.
- API 1.8: `plural`, `noun`, `resumesRow` and `tagOf` in `/cards.js`; a resume link on the board carries `startedAt`.
- API 1.9: the board error `disconnected` with `boardErrorTitle`, `whyNot` and the host state `unknown` in
  `/cards.js`; `failedHtml` in `/panels.js`.

## v1.0.4

- [docs/extending.md](docs/extending.md): every way to extend the tower, each with its contract, and what isn't one.
  It has the recipe for customizing a renderer: copy the tower page or Tower 3D out of the checkout, declare it in the
  config, layer your own stylesheet and modules on top, and take an update by copying again. There is no plugin API:
  the config, the logs and the collections hold the whole state, and the API does the work.
- The served modules (`/tower.js`, `/design.css`, `/cards.js`, `/panels.js` and the rest) are part of the renderer
  API's contract: removing or renaming an export is an API major, with a line here saying what to use instead, and
  adding one is a minor. `test/served-exports.json` lists every name they serve, and `npm test` fails on a removal that
  doesn't move the major.
- Settings live in one popover behind a gear, on the tower page and in Tower 3D (its HUD and pause card): how a wait
  rings, with each sound to play, notifications, and the colour scheme. The status counts, the host's lamp and the
  Stats bars explain themselves in one tooltip shared by both renderers, and the ? sheet has a legend of the statuses.
- API 1.3: two served modules, `/settings.js` and `/tips.js`; `tower.schemeChoice()` and `tower.chooseScheme(c)`, which
  a framed page asks of the tower that frames it. `RING_NAME` and `RING_MARK` in `/cards.js` are deprecated, kept
  until a major. A renderer that draws the Stats panel or the settings popover calls `watchTips(document)` from
  `/tips.js`: the Stats bars' readouts show through it.

## v1.0.3

**host restart** (optional): the host no longer adds its own `--settings`. Until it restarts, the one it adds comes
first and the client's, which now carries everything, replaces it, so nothing waits on the restart.

- Every worker runs Claude's fullscreen TUI, whatever your own `tui` setting, so the mouse wheel in the tower scrolls
  Claude's transcript instead of walking your prompt history. Claude takes one `--settings`, the last, so the tower
  composes it whole: the project's other repos and the fullscreen TUI.
- A worker's tab row no longer spills past its header at any width: shown tabs' titles narrow first, then the move
  keys and any shown tabs that don't fit wrap onto a line of their own, and the selected tab keeps its controls
  (tower page and Tower 3D's desk).
- A worker whose worktree is gone no longer offers Review, live or not, and `tower review` says which reason stops it.
- `POST /spawn` without a `cwd` starts in the floor's hub, the call the floor itself offers. A malformed spawn names
  the field that is wrong, where it said "Invalid input". API 1.2: spawn without `cwd`, `card.worktree.gone`, and
  spawn's exclusions (`cwd` or `cut`, `base` or `from`) in `/schema`.

## v1.0.2

Claude Code 2.1.295 is tested: the board and `tower doctor` no longer flag it. Every scenario of the fixture set
was recorded again on it and read the same as before (runbook `new-claude-release`), and the surfaces no fixture
covers were checked by hand: long prompts through `submit`, the peer registry, resume, the trust and sign-in screens.

- The "claude <version> untested" notice has a line of its own, under the sidebar's head on the tower page and above
  the HUD strip in Tower 3D. Beside the title it pushed the help and collapse buttons out of the sidebar, and in the
  HUD it squeezed the floor sign. On the tower page "host outdated" and "host down" share that line, and the bell's
  first-open label reads "🔔?", where "🔔 alerts?" alone overflowed the head.
- The selected shown tab keeps ↗, its Finder and editor buttons and ×: only its title truncates. A long title used
  to clip the controls first. Tower 3D's desk tabs had the same problem and have the same fix.

## v1.0.1

A past worker that can no longer be resumed says so before you click: its `cwd` is no longer one of its floor's
directories (the floor's hub moved, or the project left the config), or its worktree's folder is gone (removed by
Tidy, or deleted). The archive of the tower page and of Tower 3D marks it "outside the floor" or "folder gone" in
place of ↻ resume, and `tower agent` says why. Derived on the board from the config and git, never stored.

- The renderer API is `1.1`: cards carry `unresumable` (`outside` or `gone`) while their worker isn't running and
  can't be resumed where it ran, and such a card and its conversations offer no `resume`. A worker the host stopped
  that can't be resumed is no longer on duty: it moves to the archive.
- The release workflow runs `actions/checkout` and `actions/setup-node` v7, on Node 24 (v4 ran on Node 20, which
  GitHub deprecated).

## v1.0.0

The first public release. A host owns every Claude Code session in a real PTY and logs everything about it; the
bridge derives the board from the logs; the tower serves the board and the renderer API at `127.0.0.1:4317` (the config's `port`), with
two renderers, the tower page and Tower 3D (`npm run tower3d`). `npm run setup` installs, writes a first config,
checks the machine and starts everything; `tower up`, `down`, `doctor` and `update` run it after.

- **host restart**, from a checkout that ran the tower before this release.
- **API major**: the renderer API's version is `major.minor`, starting at `1.0`, where it was one integer (23 last).
  `tower.js` reads boards from any tower of its own major at its own minor or newer, and a renderer kept apart pins
  the version it was written against in its script URL (`/tower.js?v=1.0`).
- **config**: `port`, where the tower serves (4317 unless set; the `TOWER_PORT` variable is gone), `renderers` and
  `renderer` (renderers served at `/r/<name>/`), `editor`, `user.name`, `callsigns`,
  `retention.days`, each project's `plugins`, `worktrees`, `hiring` and `brief`, each collection's `description`,
  what it is for, shown to the user and the workers wherever it is listed, and the `item` shelf entry (a page kept in
  one of the project's collections): `docs/config.md` says what each takes, and `tower config check` checks an edit. Items kept from now on are named by the moment and a slug (`20261008T130025Z-life-garden.html`); items
  already kept keep their names.
- The `tower` command prints an expected failure as one line with its fix. `tower api` lists the API's verbs and
  reads, and `tower whoami` names the floor's shelf, its collections and the config.
