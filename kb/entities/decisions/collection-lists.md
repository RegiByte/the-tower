---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "A collection of documents is a list to search, titled by one read",
  "summary": "A collection's view and a markdown shelf entry list their files as a search box over rows of a title, a date and the first line, grouped by month where the rows are dated, each a row in the shared list (`mountItemList`). The titles and first lines come from one read per collection or shelf entry (`titles/…`), derived from the files on each read and never stored.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-04",
  "refs": [
    "hub/src/shared/item-list.ts#mountItemList",
    "hub/src/shared/item-list.ts#byMonth",
    "hub/src/shared/item-list.ts#dateInName",
    "hub/src/shared/titles.ts#headlineOf",
    "hub/src/shared/titles.ts#firstLineIn",
    "hub/src/tower/http-shelf.ts#shelfTitles",
    "hub/src/tower/http-shelf.ts#collectionTitles",
    "hub/src/views/collection.ts#mount",
    "hub/src/views/shelf.ts#mount"
  ]
}
---
**Problem.** A long collection (a floor's session logs on the shelf, its drafts) was a column of bare names, or under
560 px a sideways row of pills: no way to find a document but to scroll for it, and nothing about a document but its
name.

**Why.** A document is found by what it says. Its title and first line are in its text, so they are derived where it
is read ([[logs-are-facts]]: nothing about a file is stored beside it), and the list belongs in shared code so every
renderer, the phone first, lists alike ([[renderer-is-disposable]]).

**How.**
- [`titles/collection/<project>/<collection>`](ref:hub/src/tower/http-shelf.ts#collectionTitles) and
  [`titles/shelf/<project>/<n>`](ref:hub/src/tower/http-shelf.ts#shelfTitles) answer each file as a `Headline`
  ([`headlineOf`](ref:hub/src/shared/titles.ts#headlineOf)): its title as the text names it (else its tag or file
  name), its first line after the title that is no heading and sits in no fenced block
  ([`firstLineIn`](ref:hub/src/shared/titles.ts#firstLineIn), so a policy's json header is passed over), and when it
  last changed. Read from the files each time.
- [`mountItemList`](ref:hub/src/shared/item-list.ts#mountItemList) draws a search box over the rows, morphing only the
  rows as the user types (every word must be in the title or first line), grouped where the month changes
  ([`byMonth`](ref:hub/src/shared/item-list.ts#byMonth)) under sticky headings. A row also says what its file is called
  besides its title (a kept item's tag and keeper, a shelf file's name), which the search matches too: workers name
  items by tag. A row can carry an `area` that makes it its subject's menu area: `tower/collection` gives each kept
  item's row one where the renderer lends `kit.menuArea`, so a right-click opens that item's menu ([[web-tower]]).
  Its look, [`itemListCss`](ref:hub/src/shared/design.ts#itemListCss), is one of the components every page's
  `/design.css` carries, so a list mounted anywhere is drawn alike with nothing more loaded: the new-worker form's floor
  list among them, which ran its rows together where only the views that mount a list had loaded its look.
- `tower/collection` lists its items newest first, dated by when they changed, and reads the titles again when an item
  comes, goes or changes on the board. `tower/shelf` keeps the entry's order and dates a file by a date its name
  carries ([`dateInName`](ref:hub/src/shared/item-list.ts#dateInName)): a session log's date is the session's, not its
  last edit, and an entry of undated files (status notes) is one list in its own order. Under 560 px the list and the
  file take turns: a row opens the file, its back shows the list.

**Alternatives considered.**
- Titles read per item in the client, as `keptTitles` does for the sidebar's trays: a long shelf entry (a few hundred
  session logs, a megabyte and more) costs as many reads and every byte of them over the phone's link, where one read
  answers some tens of kilobytes. Measured on a sandbox, 300 files of 6 KB: the read takes about 8 ms, against 3 ms
  for the bare list of files, so it keeps no cache.
- Titles on the board: the board carries no content, and every edit to a kept file would move it for every client.
- Grouping every shelf entry by when its files changed: a status entry's notes would be reordered and split by month.

**Impact.** Two reads added in API 2.71 ([[tower-server]]). The shelf's row of pills is gone. Tower 3D and the
sidebar's trays still title items per item ([[collection-trays]]), which a short tray can afford.
