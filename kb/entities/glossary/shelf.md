---
{
  "reviewed": "2026-12-30",
  "type": "term",
  "name": "Shelf",
  "summary": "A project's pages kept beside its sessions, in the config or contributed by the extensions on its floor: a built html page, a markdown glob, a url shown in place by the tower page, a link opened in a new tab, a declared renderer, or an item of one of its collections.",
  "in": "tower",
  "refs": [
    "hub/src/shared/model.ts#ShelfEntry",
    "hub/src/views/shelf.ts#mount",
    "hub/src/shelf.ts#shelfProblem",
    "hub/docs/config.md"
  ]
}
---
An `html` entry framed by the tower reads the live board through `/tower.js` ([[renderer-api]]). Its files beside it
load as scripts, stylesheets and images but can't be fetched, so a page that fetches its own (as [[tower3d]] fetches
its models) is a declared renderer, shelved as a `renderer` entry ([[bundled-renderer]]). An `item` entry names a file
kept in one of the project's collections, so a page a worker made lives in no checkout ([[shelf-items]]). An extension
may add entries that name no path (`renderer`, `item`, `url`, `link`), after the config's, marked `from` it.

A markdown entry's file, open in the tower page ([`tower/shelf`](ref:hub/src/views/shelf.ts#mount)) or Tower 3D's
reader, follows its versions while it is open (`tower.versions('shelf/<project>/<n>/<file>')`, [[tower-server]]): a
worker's edit draws it again where it was scrolled to, and a file deleted stays drawn as it was until it is written
again. The list of files is read as the entry opens, so a file newly
matching the glob shows once it is opened again. It is a list to search, each file by its title and first line
([[collection-lists]]), a column beside the file, or in turn with the file where the view is under 560 px wide (a
phone).

The shelf is not a [[collection]]. Workers learn it from the handbook (the user's word "shelf" means this), see the
floor's entries in `tower whoami`, and edit them through `tower config` ([[config-writes]]), which refuses an entry
`tower config check` would name as one that can't show ([`shelfProblem`](ref:hub/src/shelf.ts#shelfProblem)). The
tower re-reads the config, so an edit shows without a restart ([[system-root]]).
